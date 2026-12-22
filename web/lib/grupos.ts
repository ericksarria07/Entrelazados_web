// ==========================================================================
// COMPRA EN GRUPO: talleres cercanos juntan sus cantidades para llegar al precio por volumen de una
// publicación. Quien abre el grupo elige el escalón (la meta), el plazo y el radio; se suman los
// emprendedores que estén a ese radio por carretera de quien lo abrió.
//   - Al llegar a la meta queda «Lograda» en esa misma transacción y se crea una solicitud de compra
//     por participante (trato 'Pendiente' de tipo 'Oferta', al precio de la meta, con compra_grupo_id).
//     El proveedor las acepta como cualquier solicitud; el pago y la entrega los acuerda cada uno.
//   - Si vence sin llegar, la corrida de cada hora la cierra «Vencida»: no se compra nada.
//   - Si borran, agotan o cambian el precio por cantidad de la publicación, se cancela.
// Los participantes ven cuántos son y cuánto llevan, nunca quiénes son. Reglas puras: lib/grupos-reglas.ts.
// ==========================================================================
import type { Pool, PoolClient } from "pg";
import { exigirSinBloqueo } from "@/lib/bloqueos";
import { exigirSubastaSinPujas } from "@/lib/compras";
import { estaAgotada, leerCantidad, textoCantidad, totalCompra } from "@/lib/compras-reglas";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { distanciasA } from "@/lib/distancias";
import { avance, cabeEnDisponible, leerNuevoGrupo, MAX_AVISADOS_GRUPO, maximoPorTaller, textoCierre, textoMaximoPorTaller } from "@/lib/grupos-reglas";
import { ErrorHttp } from "@/lib/http";
import { enviarNotificaciones, type AvisoNotificacion } from "@/lib/notificaciones";
import { aTodos, aUsuario } from "@/lib/tiempo-real";
import { cordobas, enteroPositivo } from "@/lib/utilidades";
import { escalonesGuardados } from "@/lib/volumen-reglas";

const noExiste = () => new ErrorHttp(404, "Esa compra en grupo no existe.");

type FilaGrupo = {
  grupo_id: number;
  oferta_id: number;
  creador_id: number;
  cantidad_meta: string;
  precio_meta: string;
  radio_km: number;
  vence_en: Date;
  estado: string;
  titulo_material: string;
  unidad_medida: string;
  precio: string;
  proveedor_id: number;
  proveedor: string | null;
  lleva: string;
  talleres: number;
  mia: string | null;
};

// Lo que ve un emprendedor de un grupo (nunca quiénes son los demás)
function vista(g: FilaGrupo, yo: number, km: number | null = null) {
  const meta = Number(g.cantidad_meta);
  return {
    grupoId: g.grupo_id,
    ofertaId: g.oferta_id,
    titulo: g.titulo_material,
    unidad: g.unidad_medida,
    proveedor: g.proveedor ?? "Proveedor",
    proveedorId: g.proveedor_id,
    precioNormal: Number(g.precio),
    precioMeta: Number(g.precio_meta),
    meta,
    radioKm: g.radio_km,
    venceEn: new Date(g.vence_en).toISOString(),
    cierre: textoCierre(g.vence_en),
    estado: g.estado,
    talleres: g.talleres,
    ...avance(Number(g.lleva), meta),
    miCantidad: g.mia === null ? null : Number(g.mia),
    soyCreador: g.creador_id === yo,
    km,
  };
}

const CONSULTA = (donde: string) => `
  SELECT g.grupo_id, g.oferta_id, g.creador_id, g.cantidad_meta, g.precio_meta, g.radio_km, g.vence_en, g.estado,
         o.titulo_material, o.unidad_medida, o.precio, o.proveedor_id, p.nombre_razon_social AS proveedor,
         coalesce((SELECT sum(cantidad) FROM compras_grupo_participantes x WHERE x.grupo_id = g.grupo_id), 0) AS lleva,
         (SELECT count(*)::int FROM compras_grupo_participantes x WHERE x.grupo_id = g.grupo_id) AS talleres,
         (SELECT cantidad FROM compras_grupo_participantes x WHERE x.grupo_id = g.grupo_id AND x.usuario_id = $1) AS mia
  FROM compras_grupo g
  JOIN ofertas o ON o.oferta_id = g.oferta_id
  LEFT JOIN perfiles_usuarios p ON p.usuario_id = o.proveedor_id
  WHERE ${donde}`;

// ------------------------------------------------------------------ consultas

// Grupos abiertos a los que me puedo sumar (estoy dentro de su radio) y los míos, primero los que cierran antes
export async function gruposCerca(yo: number, ofertaId?: number | null) {
  const { rows } = await obtenerPool().query<FilaGrupo>(
    CONSULTA(`g.estado = 'Abierta' AND g.vence_en > now() ${ofertaId ? "AND g.oferta_id = $2" : ""} ORDER BY g.vence_en`),
    ofertaId ? [yo, ofertaId] : [yo]
  );
  const distancias = await distanciasA(yo, [...new Set(rows.map((g) => g.creador_id))]);
  return rows
    .map((g) => ({ g, km: g.creador_id === yo ? 0 : (distancias.get(g.creador_id)?.km ?? null) }))
    .filter(({ g, km }) => g.mia !== null || (km !== null && km <= g.radio_km))
    .map(({ g, km }) => vista(g, yo, km));
}

export async function grupo(yo: number, idGrupo: unknown) {
  const grupoId = enteroPositivo(idGrupo);
  if (!grupoId) throw noExiste();
  const { rows } = await obtenerPool().query<FilaGrupo>(CONSULTA("g.grupo_id = $2"), [yo, grupoId]);
  if (!rows[0]) throw noExiste();
  return vista(rows[0], yo);
}

// Los grupos en los que estoy (abiertos y cerrados de los últimos 60 días), para el dashboard
export async function misGrupos(yo: number) {
  const { rows } = await obtenerPool().query<FilaGrupo>(
    CONSULTA(
      `EXISTS (SELECT 1 FROM compras_grupo_participantes x WHERE x.grupo_id = g.grupo_id AND x.usuario_id = $1)
       AND (g.estado = 'Abierta' OR g.cerrado_en > now() - interval '60 days') ORDER BY g.estado = 'Abierta' DESC, g.vence_en DESC`
    ),
    [yo]
  );
  return rows.map((g) => vista(g, yo));
}

// ------------------------------------------------------------------ abrir

export async function abrirGrupo(yo: number, body: Record<string, unknown>, urlBase: string | null) {
  const ofertaId = enteroPositivo(body.ofertaId);
  if (!ofertaId) throw new ErrorHttp(404, "Esa publicación ya no existe.");
  const r = await enTransaccion(async (c) => {
    const oferta = await ofertaParaGrupo(c, ofertaId, yo);
    const leido = leerNuevoGrupo(body, escalonesGuardados(oferta.escalones_precio));
    if ("error" in leido) throw new ErrorHttp(400, leido.error, { campo: leido.campo });
    if (!cabeEnDisponible(leido.cantidad, oferta.disponible)) throw new ErrorHttp(409, `Solo quedan ${textoCantidad(oferta.disponible!, oferta.unidad_medida)}.`);
    const { rows: ya } = await c.query("SELECT 1 FROM compras_grupo WHERE oferta_id = $1 AND creador_id = $2 AND estado = 'Abierta'", [ofertaId, yo]);
    if (ya.length) throw new ErrorHttp(409, "Ya abriste una compra en grupo de esta publicación. Compartila para que se sumen.");
    const {
      rows: [g],
    } = await c.query<{ grupo_id: number }>(
      `INSERT INTO compras_grupo (oferta_id, creador_id, cantidad_meta, precio_meta, radio_km, vence_en)
       VALUES ($1, $2, $3, $4, $5, now() + make_interval(days => $6)) RETURNING grupo_id`,
      [ofertaId, yo, leido.meta, leido.precio, leido.radioKm, leido.dias]
    );
    await c.query("INSERT INTO compras_grupo_participantes (grupo_id, usuario_id, cantidad) VALUES ($1, $2, $3)", [g.grupo_id, yo, leido.cantidad]);
    return { grupoId: g.grupo_id, titulo: oferta.titulo_material, unidad: oferta.unidad_medida, ...leido };
  });

  // Aviso a los talleres que están dentro del radio (como mucho 50, los más cercanos primero)
  const { rows: emprendedores } = await obtenerPool().query<{ id: number }>(
    `SELECT usuario_id AS id FROM usuarios
     WHERE lower(tipo_rol) = 'emprendedor' AND estado_cuenta = 'Activo' AND eliminada_en IS NULL AND usuario_id <> $1`,
    [yo]
  );
  // El aviso les dice a ellos a cuántos km está quien lo abrió: su punto también va redondeado
  const distancias = await distanciasA(yo, emprendedores.map((e) => e.id), { redondearOrigen: true });
  const cerca = [...distancias].filter(([, d]) => d.km <= r.radioKm).sort((a, b) => a[1].km - b[1].km).slice(0, MAX_AVISADOS_GRUPO);
  await enviarNotificaciones(
    cerca.map(([id, d]) => ({
      usuarioId: id,
      tipo: "GrupoCerca",
      referenciaId: r.grupoId,
      titulo: `Compra en grupo cerca: «${r.titulo}»`.slice(0, 120),
      mensaje: `Un taller a ${Math.round(d.km)} km junta ${textoCantidad(r.meta, r.unidad)} para pagar ${cordobas(r.precio)} c/u. Sumate antes de ${r.dias} días.`,
      enlace: "/mercado#tab-grupos",
    })),
    urlBase
  );
  aTodos("grupos:cambio", { grupoId: r.grupoId });
  return { grupoId: r.grupoId, avisados: cerca.length };
}

type OfertaGrupo = { proveedor_id: number; titulo_material: string; unidad_medida: string; precio: string; escalones_precio: unknown; disponible: number | null };

// La publicación sigue a la venta, no es mía y no hay bloqueo con el proveedor (bloquea la fila)
async function ofertaParaGrupo(c: PoolClient, ofertaId: number, yo: number): Promise<OfertaGrupo> {
  const {
    rows: [o],
  } = await c.query(
    `SELECT o.proveedor_id, o.titulo_material, o.unidad_medida, o.precio, o.escalones_precio, o.cantidad_disponible, o.agotada, u.estado_cuenta
     FROM ofertas o JOIN usuarios u ON u.usuario_id = o.proveedor_id WHERE o.oferta_id = $1 FOR UPDATE OF o`,
    [ofertaId]
  );
  if (!o) throw new ErrorHttp(404, "Esa publicación ya no existe.");
  if (o.proveedor_id === yo) throw new ErrorHttp(403, "No podés comprar tu propia publicación.");
  if (String(o.estado_cuenta ?? "").toLowerCase() !== "activo") throw new ErrorHttp(409, "Este proveedor no está disponible en este momento.");
  await exigirSinBloqueo(c, yo, o.proveedor_id);
  await exigirSubastaSinPujas(c, ofertaId);
  const disponible = o.cantidad_disponible === null ? null : Number(o.cantidad_disponible);
  if (estaAgotada({ agotada: o.agotada, disponible })) throw new ErrorHttp(409, "Esta publicación está agotada.");
  return { ...o, disponible };
}

// ------------------------------------------------------------------ sumarse, cambiar, salir

// Sumarme o cambiar mi cantidad. Si con eso se llega a la meta, el grupo se logra en esta misma transacción.
export async function participar(yo: number, idGrupo: unknown, cantidadPedida: unknown, urlBase: string | null) {
  const grupoId = enteroPositivo(idGrupo);
  if (!grupoId) throw noExiste();
  const cantidad = leerCantidad(cantidadPedida);
  if (!cantidad) throw new ErrorHttp(400, "Escribí cuánto querés comprar, mayor que 0 y con 2 decimales como máximo.", { campo: "cantidad" });

  // La distancia se mide antes de la transacción (puede consultar el servicio de rutas): no se deja
  // el grupo bloqueado mientras tanto. El radio y quien lo abrió no cambian nunca.
  const {
    rows: [datos],
  } = await obtenerPool().query<{ creador_id: number; radio_km: number; estoy: boolean }>(
    `SELECT creador_id, radio_km, EXISTS (SELECT 1 FROM compras_grupo_participantes x WHERE x.grupo_id = g.grupo_id AND x.usuario_id = $2) AS estoy
     FROM compras_grupo g WHERE grupo_id = $1`,
    [grupoId, yo]
  );
  if (!datos) throw noExiste();
  if (!datos.estoy && datos.creador_id !== yo) {
    const d = (await distanciasA(yo, [datos.creador_id])).get(datos.creador_id);
    if (!d || d.km > datos.radio_km) throw new ErrorHttp(403, `Esta compra en grupo es para talleres a ${datos.radio_km} km o menos de quien la abrió.`);
  }

  const r = await enTransaccion(async (c) => {
    // FOR UPDATE: dos personas que completan la meta a la vez no la cierran dos veces
    const g = await grupoAbiertoParaCambiar(c, grupoId);
    const oferta = await ofertaParaGrupo(c, g.oferta_id, yo);
    const meta = Number(g.cantidad_meta);
    if (cantidad > maximoPorTaller(meta)) throw new ErrorHttp(400, textoMaximoPorTaller(meta), { campo: "cantidad" });
    const {
      rows: [{ otros }],
    } = await c.query<{ otros: string }>(
      "SELECT coalesce(sum(cantidad), 0) AS otros FROM compras_grupo_participantes WHERE grupo_id = $1 AND usuario_id <> $2",
      [grupoId, yo]
    );
    const lleva = Number(otros) + cantidad;
    if (!cabeEnDisponible(lleva, oferta.disponible))
      throw new ErrorHttp(409, `El proveedor tiene ${textoCantidad(oferta.disponible!, oferta.unidad_medida)}: pedí una cantidad menor.`, { campo: "cantidad" });
    await c.query(
      `INSERT INTO compras_grupo_participantes (grupo_id, usuario_id, cantidad) VALUES ($1, $2, $3)
       ON CONFLICT (grupo_id, usuario_id) DO UPDATE SET cantidad = EXCLUDED.cantidad`,
      [grupoId, yo, cantidad]
    );
    if (lleva < Number(g.cantidad_meta)) return { lograda: null };
    return { lograda: await lograr(c, grupoId, g, oferta) };
  });

  aTodos("grupos:cambio", { grupoId });
  if (r.lograda) await avisarLograda(r.lograda, urlBase);
  return { ...(await grupo(yo, grupoId)), lograda: !!r.lograda };
}

export async function salir(yo: number, idGrupo: unknown) {
  const grupoId = enteroPositivo(idGrupo);
  if (!grupoId) throw noExiste();
  await enTransaccion(async (c) => {
    const g = await grupoAbiertoParaCambiar(c, grupoId);
    if (g.creador_id === yo) throw new ErrorHttp(409, "Abriste esta compra en grupo: para dejarla, cancelala.");
    const { rowCount } = await c.query("DELETE FROM compras_grupo_participantes WHERE grupo_id = $1 AND usuario_id = $2", [grupoId, yo]);
    if (!rowCount) throw new ErrorHttp(404, "No estás en esta compra en grupo.");
  });
  aTodos("grupos:cambio", { grupoId });
  return { ok: true };
}

// Quien la abrió la cancela mientras siga abierta: se avisa a los demás
export async function cancelarGrupo(yo: number, idGrupo: unknown, urlBase: string | null) {
  const grupoId = enteroPositivo(idGrupo);
  if (!grupoId) throw noExiste();
  const avisos = await enTransaccion(async (c) => {
    const g = await grupoAbiertoParaCambiar(c, grupoId);
    if (g.creador_id !== yo) throw new ErrorHttp(403, "Solo quien abrió la compra en grupo la puede cancelar.");
    return cerrarSinCompra(c, [grupoId], "Cancelada", "quien la abrió la canceló");
  });
  await enviarNotificaciones(avisos.filter((a) => a.usuarioId !== yo), urlBase);
  aTodos("grupos:cambio", { grupoId });
  return { ok: true };
}

type GrupoBloqueado = { grupo_id: number; oferta_id: number; creador_id: number; cantidad_meta: string; precio_meta: string; radio_km: number };

async function grupoAbiertoParaCambiar(c: PoolClient, grupoId: number): Promise<GrupoBloqueado> {
  const {
    rows: [g],
  } = await c.query<GrupoBloqueado & { estado: string; vencida: boolean }>(
    `SELECT grupo_id, oferta_id, creador_id, cantidad_meta, precio_meta, radio_km, estado, vence_en <= now() AS vencida
     FROM compras_grupo WHERE grupo_id = $1 FOR UPDATE`,
    [grupoId]
  );
  if (!g) throw noExiste();
  if (g.estado !== "Abierta" || g.vencida) throw new ErrorHttp(409, "Esta compra en grupo ya cerró.");
  return g;
}

// ------------------------------------------------------------------ lograda

type Lograda = {
  grupoId: number;
  proveedorId: number;
  titulo: string;
  unidad: string;
  precio: number;
  tratos: { tratoId: number; usuarioId: number; cantidad: number; total: number }[];
};

// Una solicitud de compra por participante, al precio de la meta, y el aviso en el chat de cada uno
async function lograr(c: PoolClient, grupoId: number, g: GrupoBloqueado, oferta: OfertaGrupo): Promise<Lograda> {
  const precio = Number(g.precio_meta);
  const { rows: participantes } = await c.query<{ usuario_id: number; cantidad: string }>(
    "SELECT usuario_id, cantidad FROM compras_grupo_participantes WHERE grupo_id = $1 ORDER BY unido_en",
    [grupoId]
  );
  const tratos: Lograda["tratos"] = [];
  for (const p of participantes) {
    const cantidad = Number(p.cantidad);
    const total = totalCompra(precio, cantidad);
    const {
      rows: [t],
    } = await c.query<{ trato_id: number }>(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total,
                                    cantidad, unidad_medida, precio_unitario, precio_lista, estado_trato, compra_grupo_id)
       VALUES ($1, $2, 'Oferta', $3, $4, $5, $6, $7, $8, $9, 'Pendiente', $10) RETURNING trato_id`,
      [oferta.proveedor_id, p.usuario_id, g.oferta_id, `Compra en grupo: ${oferta.titulo_material}`.slice(0, 255), total, cantidad, oferta.unidad_medida, precio, Number(oferta.precio), grupoId]
    );
    tratos.push({ tratoId: t.trato_id, usuarioId: p.usuario_id, cantidad, total });
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      p.usuario_id,
      oferta.proveedor_id,
      `🤝 [Aviso automático de EntreLazados] Compra en grupo lograda de «${oferta.titulo_material}». Mi parte: ${textoCantidad(cantidad, oferta.unidad_medida)} a ${cordobas(precio)} c/u (total ${cordobas(total)}). Podés aceptar o rechazar la solicitud en tu dashboard.`,
    ]);
  }
  await c.query("UPDATE compras_grupo SET estado = 'Lograda', cerrado_en = now() WHERE grupo_id = $1", [grupoId]);
  return { grupoId, proveedorId: oferta.proveedor_id, titulo: oferta.titulo_material, unidad: oferta.unidad_medida, precio, tratos };
}

async function avisarLograda(l: Lograda, urlBase: string | null) {
  const totalCantidad = l.tratos.reduce((s, t) => s + t.cantidad, 0);
  const resumen = `${l.tratos.length} talleres juntaron ${textoCantidad(totalCantidad, l.unidad)} a ${cordobas(l.precio)} c/u.`;
  for (const t of l.tratos) aUsuario(t.usuarioId, "chat:mensaje", { remitenteId: t.usuarioId, destinatarioId: l.proveedorId });
  aUsuario(l.proveedorId, "chat:mensaje", { destinatarioId: l.proveedorId });
  const avisos: AvisoNotificacion[] = [
    {
      usuarioId: l.proveedorId,
      tipo: "GrupoLogradoProveedor",
      referenciaId: l.grupoId,
      titulo: `Compra en grupo de «${l.titulo}»`.slice(0, 120),
      mensaje: `${resumen} Tenés ${l.tratos.length} solicitudes para aceptar en tu dashboard.`,
      enlace: "/dashboard",
      correo: {
        asunto: `Compra en grupo: ${l.titulo}`,
        titulo: "Te llegó una compra en grupo",
        parrafos: [`Sobre «${l.titulo}»: ${resumen}`, "Cada taller te mandó su solicitud: aceptalas en tu dashboard y acordá el pago y la entrega con cada uno por el chat."],
        textoBoton: "Ver las solicitudes",
      },
    },
    ...l.tratos.map((t) => ({
      usuarioId: t.usuarioId,
      tipo: "GrupoLogrado",
      referenciaId: t.tratoId,
      titulo: `¡Se logró la compra en grupo de «${l.titulo}»!`.slice(0, 120),
      mensaje: `Tu parte: ${textoCantidad(t.cantidad, l.unidad)} a ${cordobas(l.precio)} c/u (total ${cordobas(t.total)}). El proveedor tiene que aceptar tu solicitud.`,
      enlace: "/dashboard",
      correo: {
        asunto: `Compra en grupo lograda: ${l.titulo}`,
        titulo: "¡Se logró la compra en grupo!",
        parrafos: [`${resumen}`, `Tu parte: ${textoCantidad(t.cantidad, l.unidad)} por ${cordobas(t.total)}. Seguí tu solicitud en el dashboard; el pago y la entrega los acordás con el proveedor.`],
        textoBoton: "Ver mi solicitud",
      },
    })),
  ];
  await enviarNotificaciones(avisos, urlBase);
}

// ------------------------------------------------------------------ cerrar sin compra

// Marca los grupos y arma el aviso para cada participante (se manda después del COMMIT)
async function cerrarSinCompra(c: Pool | PoolClient, grupoIds: number[], estado: "Vencida" | "Cancelada", motivo: string): Promise<AvisoNotificacion[]> {
  if (!grupoIds.length) return [];
  // Primero se cierran los grupos y después se lee a quién avisar (un UPDATE … FROM con varios
  // participantes devolvería una sola fila por grupo)
  const { rows: cerrados } = await c.query<{ grupo_id: number }>(
    "UPDATE compras_grupo SET estado = $2, cerrado_en = now() WHERE grupo_id = ANY($1) AND estado = 'Abierta' RETURNING grupo_id",
    [grupoIds, estado]
  );
  if (!cerrados.length) return [];
  const { rows } = await c.query<{ grupo_id: number; usuario_id: number; titulo: string }>(
    `SELECT x.grupo_id, x.usuario_id, o.titulo_material AS titulo
     FROM compras_grupo_participantes x JOIN compras_grupo g ON g.grupo_id = x.grupo_id JOIN ofertas o ON o.oferta_id = g.oferta_id
     WHERE x.grupo_id = ANY($1)`,
    [cerrados.map((g) => g.grupo_id)]
  );
  return rows.map((f) => ({
    usuarioId: f.usuario_id,
    tipo: "GrupoCerrado",
    referenciaId: f.grupo_id,
    titulo: `Terminó la compra en grupo de «${f.titulo}»`.slice(0, 120),
    mensaje: `No se compró nada: ${motivo}. Podés comprar tu parte por tu cuenta en el Mercado.`,
    enlace: "/mercado",
  }));
}

// La corrida de cada hora: las que vencieron sin llegar a la meta
export async function cerrarGruposVencidos(urlBase: string | null): Promise<number> {
  const pool = obtenerPool();
  const { rows } = await pool.query<{ grupo_id: number }>("SELECT grupo_id FROM compras_grupo WHERE estado = 'Abierta' AND vence_en <= now()");
  if (!rows.length) return 0;
  const avisos = await cerrarSinCompra(pool, rows.map((r) => r.grupo_id), "Vencida", "el grupo no llegó a la cantidad a tiempo");
  await enviarNotificaciones(avisos, urlBase);
  aTodos("grupos:cambio", { motivo: "vencidas" });
  return rows.length;
}

// Al borrar o agotar la publicación, o al quitar el precio por cantidad al que apuntaban. Con `escalones`
// (al editar) solo se cancelan los grupos cuya meta y precio ya no están entre los escalones nuevos.
export async function cancelarGruposDeOferta(
  c: Pool | PoolClient,
  ofertaId: number,
  motivo: string,
  escalones?: { desde: number; precio: number }[]
): Promise<AvisoNotificacion[]> {
  const { rows } = await c.query<{ grupo_id: number; cantidad_meta: string; precio_meta: string }>(
    "SELECT grupo_id, cantidad_meta, precio_meta FROM compras_grupo WHERE oferta_id = $1 AND estado = 'Abierta'",
    [ofertaId]
  );
  const afectados = rows.filter(
    (g) => !escalones || !escalones.some((e) => e.desde === Number(g.cantidad_meta) && e.precio === Number(g.precio_meta))
  );
  return cerrarSinCompra(c, afectados.map((g) => g.grupo_id), "Cancelada", motivo);
}

// Al eliminar una cuenta (lib/eliminar-cuenta.ts): se cancelan los grupos abiertos que abrió y los de
// sus publicaciones, y se borran sus participaciones. Devuelve los avisos para los demás.
export async function cancelarGruposDeCuenta(c: PoolClient, yo: number): Promise<AvisoNotificacion[]> {
  const { rows } = await c.query<{ grupo_id: number }>(
    `SELECT g.grupo_id FROM compras_grupo g JOIN ofertas o ON o.oferta_id = g.oferta_id
     WHERE g.estado = 'Abierta' AND (g.creador_id = $1 OR o.proveedor_id = $1)`,
    [yo]
  );
  const avisos = await cerrarSinCompra(c, rows.map((r) => r.grupo_id), "Cancelada", "una de las cuentas dejó EntreLazados");
  await c.query("DELETE FROM compras_grupo_participantes WHERE usuario_id = $1", [yo]);
  return avisos.filter((a) => a.usuarioId !== yo);
}
