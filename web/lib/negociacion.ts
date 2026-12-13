// ==========================================================================
// NEGOCIAR EL PRECIO DE UNA COMPRA DIRECTA (reglas en negociacion-reglas.ts).
// La primera propuesta la hace el comprador al pedir la compra (lib/compras.ts). Aquí se responde:
// aceptar pasa por cambiarEstado (lib/tratos.ts), que deja el trato en proceso con ese precio y
// descuenta la cantidad disponible; rechazar y contraofertar se quedan en Pendiente.
// Cada respuesta avisa a la otra parte por el chat y la campana ("PropuestaPrecio").
// ==========================================================================
import { enTransaccion } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { ACCIONES, type Accion, impedimentoPropuesta, leerPrecioPropuesto, textoRonda } from "@/lib/negociacion-reglas";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { aUsuario } from "@/lib/tiempo-real";
import { cambiarEstado, loteDelTrato } from "@/lib/tratos";
import { cordobas } from "@/lib/utilidades";

const NO_EXISTE = "Ese trato no existe o no participas en él.";

export async function responderPropuesta(
  { tratoId, usuarioId, accion, precio: precioPedido }: { tratoId: number; usuarioId: number; accion: unknown; precio?: unknown },
  urlBase: string | null
) {
  if (!ACCIONES.includes(accion as Accion)) throw new ErrorHttp(400, "Acción no válida. Usa aceptar, rechazar o contraofertar.");
  if (!Number.isInteger(tratoId) || tratoId <= 0) throw new ErrorHttp(404, NO_EXISTE);
  if (accion === "aceptar") {
    const r = await cambiarEstado({ tratoId, usuarioId, estado: "EnProceso", motivo: null }, urlBase, { aceptarPropuesta: true });
    return { accion, estado: "EnProceso", precio: r.acuerdo?.precio ?? null, total: r.acuerdo?.total ?? null };
  }

  const r = await enTransaccion(async (c) => {
    // Mismo orden de bloqueo que cambiarEstado y que al pedir la compra: primero la publicación
    const {
      rows: [origen],
    } = await c.query<{ tipo_origen: string; origen_id: number | null }>(
      "SELECT tipo_origen, origen_id FROM tratos_cerrados WHERE trato_id = $1 AND (proveedor_id = $2 OR emprendedor_id = $2)",
      [tratoId, usuarioId]
    );
    if (!origen) throw new ErrorHttp(404, NO_EXISTE);
    if (origen.tipo_origen === "Oferta" && origen.origen_id) {
      await c.query("SELECT 1 FROM ofertas WHERE oferta_id = $1 FOR UPDATE", [origen.origen_id]);
    }
    const {
      rows: [t],
    } = await c.query(
      `SELECT trato_id, proveedor_id, emprendedor_id, tipo_origen, estado_trato, descripcion_resumen,
              precio_unitario, precio_propuesto, propuesto_por, rondas
       FROM tratos_cerrados WHERE trato_id = $1 FOR UPDATE`,
      [tratoId]
    );
    const impedimento = impedimentoPropuesta(
      {
        estado: t.estado_trato,
        tipoOrigen: t.tipo_origen,
        precioPropuesto: t.precio_propuesto === null ? null : Number(t.precio_propuesto),
        propuestoPor: t.propuesto_por,
        rondas: t.rondas,
      },
      accion as Accion,
      usuarioId
    );
    if (impedimento) throw new ErrorHttp(409, impedimento);
    const contraparteId = t.proveedor_id === usuarioId ? t.emprendedor_id : t.proveedor_id;
    const lote = loteDelTrato(t.descripcion_resumen);
    const anterior = Number(t.precio_propuesto);
    let texto: string;
    let precio: number | null = null;
    let rondas = t.rondas as number;
    if (accion === "contraofertar") {
      // Siempre por debajo del precio de la publicación: si no, basta con aceptar la solicitud tal cual
      const leido = leerPrecioPropuesto(precioPedido, Number(t.precio_unitario));
      if ("error" in leido) throw new ErrorHttp(400, leido.error, { campo: "precio" });
      if (leido.precio === anterior) throw new ErrorHttp(400, "Ese es el mismo precio que te propusieron: acéptalo.", { campo: "precio" });
      precio = leido.precio;
      rondas += 1;
      await c.query("UPDATE tratos_cerrados SET precio_propuesto = $1, propuesto_por = $2, rondas = $3 WHERE trato_id = $4", [
        precio,
        usuarioId,
        rondas,
        tratoId,
      ]);
      texto = `💬 [Aviso automático de EntreLazados] No puedo con ${cordobas(anterior)} c/u por «${lote}». Te propongo ${cordobas(precio)} c/u (${textoRonda(rondas)}).`;
    } else {
      await c.query("UPDATE tratos_cerrados SET precio_propuesto = NULL, propuesto_por = NULL WHERE trato_id = $1", [tratoId]);
      texto = `💬 [Aviso automático de EntreLazados] No acepto ${cordobas(anterior)} c/u por «${lote}». Queda el precio de la publicación: ${cordobas(Number(t.precio_unitario))} c/u.`;
    }
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [usuarioId, contraparteId, texto]);
    return { contraparteId, lote, precio, anterior, rondas, precioLista: Number(t.precio_unitario) };
  });

  for (const id of [r.contraparteId, usuarioId]) aUsuario(id, "chat:mensaje", { remitenteId: usuarioId, destinatarioId: r.contraparteId });
  await enviarNotificaciones(
    [
      {
        usuarioId: r.contraparteId,
        tipo: "PropuestaPrecio",
        referenciaId: tratoId,
        titulo: (accion === "contraofertar" ? `Te proponen ${cordobas(r.precio)} c/u: «${r.lote}»` : `Rechazaron tu precio: «${r.lote}»`).slice(0, 120),
        mensaje:
          accion === "contraofertar"
            ? `En vez de ${cordobas(r.anterior)} c/u (${textoRonda(r.rondas)}). Acéptalo, recházalo o contraoferta desde tu dashboard.`
            : `Queda el precio de la publicación: ${cordobas(r.precioLista)} c/u.`,
        enlace: "/dashboard",
      },
    ],
    urlBase
  );
  return { accion, estado: "Pendiente", precio: r.precio, rondas: r.rondas };
}
