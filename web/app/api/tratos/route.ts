// GET /api/tratos: mis compras (emprendedor) o mis ventas (proveedor), por subasta o directas.
// Primero los que siguen abiertos (pendiente / en proceso), luego los más recientes.
// Sin ?pagina responde la lista (hasta 50); con ?pagina=N responde { datos, total, pagina, porPagina, paginas }.
// ?origen=Subasta u Oferta deja solo los de ese tipo.
// volverAPedir (solo en las compras directas completadas, para quien compró): 'si', o por qué no se puede
// pedir otra vez: 'abierta' (ya hay otra solicitud), 'agotada', 'en-subasta' (su subasta tiene pujas) o 'no-disponible'.
// propuesta (compras directas pendientes): { precio, deMi, rondas } si hay una propuesta de precio esperando respuesta.
import { urlPublica } from "@/lib/config";
import { cerrarVencidasSiToca } from "@/lib/cierre-subastas";
import { obtenerPool } from "@/lib/db";
import { json, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";
import { seCompletaEl } from "@/lib/tratos-estados";
import { leerPaginacion, respuestaPaginada } from "@/lib/utilidades";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  // Cierre perezoso: si una subasta suya acaba de vencer, el trato aparece ya
  await cerrarVencidasSiToca(urlPublica(req), { esperar: true });
  const query = new URL(req.url).searchParams;
  const pag = leerPaginacion(query, 6, 20);
  const yo = usuario.id;
  const origen = ["Subasta", "Oferta", "Cotizacion"].find((o) => o === query.get("origen"));
  const where = `WHERE (t.proveedor_id = $1 OR t.emprendedor_id = $1)${origen ? ` AND t.tipo_origen = '${origen}'` : ""}`;
  const pool = obtenerPool();
  const { rows } = await pool.query(
    `SELECT t.trato_id AS id, t.tipo_origen AS origen, t.origen_id AS "origenId",
            t.descripcion_resumen AS descripcion, t.monto_total AS monto,
            t.cantidad, t.unidad_medida AS unidad, t.estado_trato AS estado, t.fecha_cierre AS fecha,
            t.precio_unitario AS "precioUnitario", t.precio_lista AS "precioLista",
            t.precio_propuesto AS "precioPropuesto", (t.propuesto_por = $1) AS "propuestaMia", t.rondas,
            t.completado_pedido_en AS "completadoPedidoEn", (t.completado_por = $1) AS "completadoPorMi",
            (t.proveedor_id = $1) AS "soyProveedor",
            CASE WHEN t.proveedor_id = $1 THEN t.emprendedor_id ELSE t.proveedor_id END AS "contraparteId",
            COALESCE(p.nombre_razon_social, 'Usuario') AS contraparte,
            (SELECT c.puntuacion FROM calificaciones c WHERE c.trato_id = t.trato_id AND c.autor_id = $1 LIMIT 1) AS "miCalificacion",
            (SELECT c.puntuacion FROM calificaciones c WHERE c.trato_id = t.trato_id AND c.autor_id <> $1 LIMIT 1) AS "suCalificacion",
            CASE
              WHEN t.tipo_origen <> 'Oferta' OR t.estado_trato <> 'Completado' OR t.emprendedor_id <> $1 THEN NULL
              WHEN o.oferta_id IS NULL OR up.estado_cuenta IS DISTINCT FROM 'Activo' THEN 'no-disponible'
              WHEN EXISTS (SELECT 1 FROM tratos_cerrados t2
                           WHERE t2.emprendedor_id = $1 AND t2.tipo_origen = 'Oferta' AND t2.origen_id = o.oferta_id
                             AND t2.estado_trato IN ('Pendiente', 'EnProceso')) THEN 'abierta'
              WHEN o.agotada OR o.cantidad_disponible = 0 THEN 'agotada'
              WHEN EXISTS (SELECT 1 FROM subastas s JOIN pujas pj ON pj.subasta_id = s.subasta_id
                           WHERE s.oferta_id = o.oferta_id AND s.estado = 'Activa') THEN 'en-subasta'
              ELSE 'si'
            END AS "volverAPedir"
     FROM tratos_cerrados t
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = CASE WHEN t.proveedor_id = $1 THEN t.emprendedor_id ELSE t.proveedor_id END
     LEFT JOIN ofertas o ON t.tipo_origen = 'Oferta' AND o.oferta_id = t.origen_id
     LEFT JOIN usuarios up ON up.usuario_id = o.proveedor_id
     ${where}
     ORDER BY (t.estado_trato IN ('Pendiente', 'EnProceso')) DESC, t.fecha_cierre DESC, t.trato_id DESC
     LIMIT $2 OFFSET $3`,
    [yo, pag ? pag.porPagina : 50, pag ? pag.offset : 0]
  );
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const lista = rows.map(({ precioPropuesto, propuestaMia, rondas, completadoPedidoEn, completadoPorMi, ...t }) => ({
    ...t,
    monto: Number(t.monto),
    cantidad: num(t.cantidad),
    precioUnitario: num(t.precioUnitario),
    precioLista: num(t.precioLista),
    soyProveedor: !!t.soyProveedor,
    propuesta: precioPropuesto === null ? null : { precio: Number(precioPropuesto), deMi: !!propuestaMia, rondas: Number(rondas) },
    // Alguien lo marcó como completado y falta que la otra parte lo confirme
    confirmacion: completadoPedidoEn ? { pedidaPorMi: !!completadoPorMi, pedidaEn: completadoPedidoEn, seCompletaEl: seCompletaEl(completadoPedidoEn) } : null,
  }));
  if (!pag) return json(lista);
  const {
    rows: [{ total }],
  } = await pool.query(`SELECT count(*)::int AS total FROM tratos_cerrados t ${where}`, [yo]);
  return json(respuestaPaginada(lista, total, pag));
});
