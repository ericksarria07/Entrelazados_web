// ==========================================================================
// COMPRA DIRECTA: un emprendedor solicita comprar una oferta, sin subasta.
// Crea un trato 'Pendiente' con tipo_origen 'Oferta'; desde ahí sigue como los demás
// (lib/tratos.ts): el proveedor lo acepta o lo rechaza, se completa y se califica.
// El precio sale siempre de la base. No se paga en el sitio: lo acuerdan las dos partes.
// ==========================================================================
import type { PoolClient } from "pg";
import { exigirSinBloqueo } from "@/lib/bloqueos";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { CANTIDAD_MAXIMA, estaAgotada, leerCantidad, textoCantidad, totalCompra } from "@/lib/compras-reglas";
import { ErrorHttp } from "@/lib/http";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { PRECIO_MAXIMO } from "@/lib/ofertas-reglas";
import { aUsuario } from "@/lib/tiempo-real";
import { cordobas, enteroPositivo } from "@/lib/utilidades";
import { escalonesGuardados, precioPorCantidad, textoEscalon } from "@/lib/volumen-reglas";
import { leerPrecioPropuesto } from "@/lib/negociacion-reglas";

// Con la subasta ya pujada, el material no se vende por otro lado (compra directa ni en grupo).
// Primero se bloquea la subasta y después se cuentan las pujas: si una estaba entrando, ya se ve.
// Cuenta también la vencida que aún no se cierra: ese lote ya tiene ganador.
export async function exigirSubastaSinPujas(c: PoolClient, ofertaId: number): Promise<void> {
  const { rows: subastas } = await c.query<{ subasta_id: number }>(
    "SELECT subasta_id FROM subastas WHERE oferta_id = $1 AND estado = 'Activa' FOR UPDATE",
    [ofertaId]
  );
  if (!subastas.length) return;
  const { rows: pujas } = await c.query("SELECT 1 FROM pujas WHERE subasta_id = ANY($1) LIMIT 1", [subastas.map((s) => s.subasta_id)]);
  if (pujas.length) throw new ErrorHttp(409, "La subasta de este material ya tiene pujas. Podés participar en Subastas Activas.");
}

// Para el botón de cada tarjeta: ConPujas (su subasta ya tiene pujas, no se vende directo) y
// SolicitudAbierta (quien mira ya la pidió). Devuelve una función ofertaId → esos dos datos.
export async function situacionDeCompra(ofertaIds: number[], usuarioId: number | null) {
  const conPujas = new Set<number>();
  const solicitadas = new Set<number>();
  if (ofertaIds.length) {
    const { rows } = await obtenerPool().query<{ id: number; tipo: string }>(
      `SELECT s.oferta_id AS id, 'pujas' AS tipo FROM subastas s
       WHERE s.oferta_id = ANY($1) AND s.estado = 'Activa' AND EXISTS (SELECT 1 FROM pujas p WHERE p.subasta_id = s.subasta_id)
       UNION ALL
       SELECT t.origen_id, 'solicitud' FROM tratos_cerrados t
       WHERE t.emprendedor_id = $2 AND t.tipo_origen = 'Oferta' AND t.origen_id = ANY($1) AND t.estado_trato IN ('Pendiente', 'EnProceso')`,
      [ofertaIds, usuarioId]
    );
    for (const f of rows) (f.tipo === "pujas" ? conPujas : solicitadas).add(f.id);
  }
  return (ofertaId: number) => ({ ConPujas: conPujas.has(ofertaId), SolicitudAbierta: solicitadas.has(ofertaId) });
}

// Lanza ErrorHttp (400, 403, 404 o 409). precioVisto: el precio normal que mostraba la página, y
// precioUnitarioVisto: el que se aplicaba a esa cantidad (precio por volumen). Si el proveedor cambió
// alguno mientras tanto, no se crea nada y se responden el precio y los escalones nuevos.
// precioPropuesto (opcional): el comprador propone otro precio por unidad, menor (lib/negociacion.ts).
export async function solicitarCompra(
  {
    ofertaId: idOferta,
    compradorId,
    cantidad: pedida,
    precioVisto,
    precioUnitarioVisto,
    precioPropuesto: propuestoPedido,
  }: {
    ofertaId: unknown;
    compradorId: number;
    cantidad: unknown;
    precioVisto?: unknown;
    precioUnitarioVisto?: unknown;
    precioPropuesto?: unknown;
  },
  urlBase: string | null
) {
  const ofertaId = enteroPositivo(idOferta);
  const noExiste = new ErrorHttp(404, "Esa publicación ya no existe.");
  if (!ofertaId) throw noExiste;
  const cantidad = leerCantidad(pedida);
  if (!cantidad) {
    throw new ErrorHttp(400, `Escribí una cantidad mayor que 0 y de hasta ${CANTIDAD_MAXIMA.toLocaleString("es-NI")}, con 2 decimales como máximo.`);
  }

  const r = await enTransaccion(async (c) => {
    // FOR UPDATE: dos clics seguidos no crean dos solicitudes, y el precio no cambia a medio camino
    const {
      rows: [oferta],
    } = await c.query(
      `SELECT o.proveedor_id, o.titulo_material, o.precio, o.unidad_medida, o.cantidad_disponible, o.agotada, o.escalones_precio, u.estado_cuenta
       FROM ofertas o JOIN usuarios u ON u.usuario_id = o.proveedor_id
       WHERE o.oferta_id = $1 FOR UPDATE OF o`,
      [ofertaId]
    );
    if (!oferta) throw noExiste;
    if (oferta.proveedor_id === compradorId) throw new ErrorHttp(403, "No podés comprar tu propia publicación.");
    if (String(oferta.estado_cuenta ?? "").toLowerCase() === "suspendido") {
      throw new ErrorHttp(409, "Este proveedor no está disponible en este momento.");
    }
    await exigirSinBloqueo(c, compradorId, oferta.proveedor_id);
    const disponible = oferta.cantidad_disponible === null ? null : Number(oferta.cantidad_disponible);
    if (estaAgotada({ agotada: oferta.agotada, disponible })) throw new ErrorHttp(409, "Esta publicación está agotada.", { agotada: true });
    if (disponible !== null && cantidad > disponible) {
      throw new ErrorHttp(409, `Solo quedan ${textoCantidad(disponible, oferta.unidad_medida)}. Pide esa cantidad o menos.`, { disponible });
    }

    const { rows: abiertas } = await c.query(
      `SELECT 1 FROM tratos_cerrados
       WHERE emprendedor_id = $1 AND tipo_origen = 'Oferta' AND origen_id = $2 AND estado_trato IN ('Pendiente', 'EnProceso') LIMIT 1`,
      [compradorId, ofertaId]
    );
    if (abiertas.length) throw new ErrorHttp(409, "Ya tenés una solicitud abierta de esta publicación. Seguila en tu dashboard.");

    await exigirSubastaSinPujas(c, ofertaId);

    const precioNormal = Number(oferta.precio);
    const escalones = escalonesGuardados(oferta.escalones_precio);
    const { precio, escalon } = precioPorCantidad(precioNormal, escalones, cantidad);
    const vio = (v: unknown) => v !== undefined && v !== null;
    if ((vio(precioVisto) && Number(precioVisto) !== precioNormal) || (vio(precioUnitarioVisto) && Number(precioUnitarioVisto) !== precio)) {
      throw new ErrorHttp(
        409,
        `El proveedor cambió el precio: para esa cantidad ahora es ${cordobas(precio)} por unidad. Revisá el total y volvé a enviarla.`,
        { precio: precioNormal, escalones }
      );
    }
    const total = totalCompra(precio, cantidad);
    if (total > PRECIO_MAXIMO) throw new ErrorHttp(400, "El total es demasiado alto. Pedí una cantidad menor.");
    if (total <= 0) throw new ErrorHttp(400, "El total es demasiado bajo. Pedí una cantidad mayor.");
    let propuesto: number | null = null;
    if (propuestoPedido !== undefined && propuestoPedido !== null && propuestoPedido !== "") {
      const leido = leerPrecioPropuesto(propuestoPedido, precio);
      if ("error" in leido) throw new ErrorHttp(400, leido.error, { campo: "precioPropuesto" });
      propuesto = leido.precio;
    }

    const titulo = oferta.titulo_material as string;
    const unidad = oferta.unidad_medida as string;
    const {
      rows: [trato],
    } = await c.query(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total,
                                    cantidad, unidad_medida, precio_unitario, estado_trato,
                                    precio_lista, precio_propuesto, propuesto_por, rondas)
       VALUES ($1, $2, 'Oferta', $3, $4, $5, $6, $7, $8, 'Pendiente', $8, $9, $10, $11) RETURNING trato_id`,
      [
        oferta.proveedor_id,
        compradorId,
        ofertaId,
        `Compra directa: ${titulo}`.slice(0, 255),
        total,
        cantidad,
        unidad,
        precio,
        propuesto,
        propuesto === null ? null : compradorId,
        propuesto === null ? 0 : 1,
      ]
    );
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      compradorId,
      oferta.proveedor_id,
      `🛒 [Aviso automático de EntreLazados] Quiero comprar «${titulo}». Cantidad: ${textoCantidad(cantidad, unidad)}. ` +
        (escalon ? `Precio por cantidad: ${cordobas(precio)} c/u (${textoEscalon(escalon).split(":")[0].toLowerCase()}). ` : "") +
        (propuesto === null
          ? `Total: ${cordobas(total)}. Podés aceptar o rechazar la solicitud en tu dashboard.`
          : `Te propongo ${cordobas(propuesto)} c/u en vez de ${cordobas(precio)} (total ${cordobas(totalCompra(propuesto, cantidad))}). ` +
            "Podés aceptar ese precio, rechazarlo o contraofertar en tu dashboard."),
    ]);
    const {
      rows: [perfil],
    } = await c.query("SELECT nombre_razon_social FROM perfiles_usuarios WHERE usuario_id = $1", [compradorId]);
    return {
      tratoId: trato.trato_id as number,
      proveedorId: oferta.proveedor_id as number,
      comprador: (perfil?.nombre_razon_social as string | undefined) || "Un emprendedor",
      titulo,
      unidad,
      total,
      propuesto,
    };
  });

  for (const id of [r.proveedorId, compradorId]) aUsuario(id, "chat:mensaje", { remitenteId: compradorId, destinatarioId: r.proveedorId });
  const detalle =
    r.propuesto === null
      ? `${r.comprador} pide ${textoCantidad(cantidad, r.unidad)} por ${cordobas(r.total)}.`
      : `${r.comprador} pide ${textoCantidad(cantidad, r.unidad)} y propone ${cordobas(r.propuesto)} c/u (total ${cordobas(totalCompra(r.propuesto, cantidad))}).`;
  await enviarNotificaciones(
    [
      {
        usuarioId: r.proveedorId,
        tipo: "SolicitudCompra",
        referenciaId: r.tratoId,
        titulo: `Quieren comprar «${r.titulo}»`.slice(0, 120),
        mensaje: `${detalle} Acéptala o recházala en tu dashboard.`,
        enlace: "/dashboard",
        correo: {
          asunto: `Solicitud de compra: ${r.titulo}`,
          titulo: "Tenés una solicitud de compra",
          parrafos: [`Sobre «${r.titulo}»: ${detalle}`, "Entra a tu dashboard para aceptarla o rechazarla. El pago y la entrega se acuerdan por el chat."],
          textoBoton: "Ver la solicitud",
        },
      },
    ],
    urlBase
  );
  return { tratoId: r.tratoId, total: r.total, cantidad, precioPropuesto: r.propuesto };
}
