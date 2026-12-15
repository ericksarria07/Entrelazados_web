// Resumen de la actividad propia de un proveedor o un emprendedor en el dashboard: cuánto
// compró o vendió (completado y en proceso), cuántos tratos, qué compra o vende más, con
// quién y mes a mes. Solo lee los tratos de esa persona. El administrador no lo usa: él ve
// los datos de toda la plataforma (app/api/dashboard/route.ts).
import { obtenerPool } from "@/lib/db";
import { mesesDelPeriodo } from "@/lib/periodos";
import { serieMontos, ticketPromedio } from "@/lib/resumen-perfil-reglas";

// Una solicitud de compra que el proveedor aún no acepta no es un trato (igual que en los reportes)
const CUENTA = "NOT (t.tipo_origen = 'Oferta' AND t.estado_trato = 'Pendiente')";
const EN_PROCESO = "t.estado_trato IN ('Pendiente', 'EnProceso')";

// La categoría de un trato sale de lo que lo originó: la oferta, la subasta o el pedido de cotización
export const CATEGORIA_DEL_TRATO = `CASE t.tipo_origen
    WHEN 'Oferta' THEN (SELECT o.categoria_id FROM ofertas o WHERE o.oferta_id = t.origen_id)
    WHEN 'Subasta' THEN (SELECT s.categoria_id FROM subastas s WHERE s.subasta_id = t.origen_id)
    WHEN 'Cotizacion' THEN (SELECT p.categoria_id FROM pedidos_cotizacion p WHERE p.pedido_id = t.origen_id)
  END`;

const n = (v: unknown) => Number(v) || 0;

export async function resumenDelPerfil(usuarioId: number, rol: "proveedor" | "emprendedor", inicio: Date, meses: number) {
  const pool = obtenerPool();
  const q = async (sql: string) => (await pool.query(sql, [usuarioId, inicio])).rows as Record<string, unknown>[];
  const yo = rol === "proveedor" ? "t.proveedor_id = $1" : "t.emprendedor_id = $1";
  const otro = rol === "proveedor" ? "t.emprendedor_id" : "t.proveedor_id";
  const base = `FROM tratos_cerrados t WHERE ${yo} AND ${CUENTA} AND t.fecha_cierre >= $2`;

  const [[totales], porMes, categorias, contrapartes, publicaciones] = await Promise.all([
    q(`SELECT
         COALESCE(sum(t.monto_total) FILTER (WHERE t.estado_trato = 'Completado'), 0) AS "montoCompletado",
         COALESCE(sum(t.monto_total) FILTER (WHERE ${EN_PROCESO}), 0) AS "montoEnProceso",
         count(*) FILTER (WHERE t.estado_trato = 'Completado')::int AS "tratosCompletados",
         count(*) FILTER (WHERE ${EN_PROCESO})::int AS "tratosEnProceso",
         count(*) FILTER (WHERE t.estado_trato = 'Cancelado')::int AS "tratosCancelados"
       ${base}`),
    q(`SELECT to_char(t.fecha_cierre, 'YYYY-MM') AS mes,
              COALESCE(sum(t.monto_total) FILTER (WHERE t.estado_trato = 'Completado'), 0) AS completado,
              COALESCE(sum(t.monto_total) FILTER (WHERE ${EN_PROCESO}), 0) AS "enProceso"
       ${base} AND t.estado_trato <> 'Cancelado'
       GROUP BY 1`),
    // Todas las categorías en las que compró o vendió (la pantalla muestra las 5 primeras;
    // "Consultar precios" usa el precio por unidad que pagó o cobró en cada una)
    q(`SELECT x.categoria_id AS "categoriaId", COALESCE(c.nombre_categoria, 'Sin categoría') AS categoria,
              count(*)::int AS tratos, sum(x.monto_total) AS monto, avg(x.precio_unitario) AS "precioUnitario"
       FROM (SELECT t.monto_total, t.precio_unitario, ${CATEGORIA_DEL_TRATO} AS categoria_id
             ${base} AND t.estado_trato <> 'Cancelado') x
       LEFT JOIN categorias_materiales c ON c.categoria_id = x.categoria_id
       GROUP BY x.categoria_id, c.nombre_categoria
       ORDER BY monto DESC, tratos DESC, categoria`),
    q(`SELECT ${otro} AS id, COALESCE(p.nombre_razon_social, 'Cuenta eliminada') AS nombre,
              (u.eliminada_en IS NOT NULL) AS eliminada, count(*)::int AS tratos, sum(t.monto_total) AS monto
       ${base.replace("FROM tratos_cerrados t", `FROM tratos_cerrados t
         LEFT JOIN usuarios u ON u.usuario_id = ${otro}
         LEFT JOIN perfiles_usuarios p ON p.usuario_id = ${otro}`)} AND t.estado_trato <> 'Cancelado'
       GROUP BY ${otro}, p.nombre_razon_social, u.eliminada_en
       ORDER BY monto DESC, tratos DESC
       LIMIT 3`),
    // Publicaciones más vendidas (solo proveedor: compras directas de sus ofertas)
    rol === "proveedor"
      ? q(`SELECT t.origen_id AS "ofertaId", COALESCE(max(o.titulo_material), max(t.descripcion_resumen)) AS titulo,
                  (max(o.oferta_id) IS NOT NULL) AS existe, count(*)::int AS tratos, sum(t.monto_total) AS monto
           ${base.replace("FROM tratos_cerrados t", "FROM tratos_cerrados t LEFT JOIN ofertas o ON o.oferta_id = t.origen_id")}
             AND t.tipo_origen = 'Oferta' AND t.estado_trato <> 'Cancelado'
           GROUP BY t.origen_id
           ORDER BY monto DESC, tratos DESC
           LIMIT 5`)
      : Promise.resolve([]),
  ]);

  const montoCompletado = n(totales.montoCompletado);
  const tratosCompletados = n(totales.tratosCompletados);
  return {
    rol,
    montoCompletado,
    montoEnProceso: n(totales.montoEnProceso),
    tratosCompletados,
    tratosEnProceso: n(totales.tratosEnProceso),
    tratosCancelados: n(totales.tratosCancelados),
    ticketPromedio: ticketPromedio(montoCompletado, tratosCompletados),
    porMes: serieMontos(porMes as { mes: unknown; completado: unknown; enProceso: unknown }[], mesesDelPeriodo(inicio, meses)),
    categorias: categorias.map((c) => ({
      categoriaId: c.categoriaId == null ? null : n(c.categoriaId),
      categoria: String(c.categoria),
      tratos: n(c.tratos),
      monto: n(c.monto),
      precioUnitario: c.precioUnitario == null ? null : Math.round(n(c.precioUnitario) * 100) / 100,
    })),
    contrapartes: contrapartes.map((c) => ({ id: n(c.id), nombre: String(c.nombre), eliminada: !!c.eliminada, tratos: n(c.tratos), monto: n(c.monto) })),
    publicaciones: publicaciones.map((p) => ({ ofertaId: n(p.ofertaId), titulo: String(p.titulo), existe: !!p.existe, tratos: n(p.tratos), monto: n(p.monto) })),
  };
}

export type ResumenPerfil = Awaited<ReturnType<typeof resumenDelPerfil>>;

// Precio de cada material en el mercado: publicaciones disponibles (sin las agotadas) por categoría
export async function preciosDelMercado() {
  const { rows } = await obtenerPool().query(`
    SELECT c.categoria_id AS "categoriaId", c.nombre_categoria AS categoria,
           count(o.oferta_id)::int AS ofertas,
           min(o.precio) AS "precioMinimo", avg(o.precio) AS "precioPromedio", max(o.precio) AS "precioMaximo"
    FROM categorias_materiales c
    LEFT JOIN ofertas o ON o.categoria_id = c.categoria_id AND NOT o.agotada
    GROUP BY c.categoria_id, c.nombre_categoria
    ORDER BY c.nombre_categoria`);
  const precio = (v: unknown) => (v == null ? null : Math.round(n(v) * 100) / 100);
  return rows.map((r) => ({
    categoriaId: n(r.categoriaId),
    categoria: String(r.categoria),
    ofertas: n(r.ofertas),
    precioMinimo: precio(r.precioMinimo),
    precioPromedio: precio(r.precioPromedio),
    precioMaximo: precio(r.precioMaximo),
  }));
}
