// Lista de ofertas del Mercado: la usan GET /api/ofertas y la primera página que arma el servidor
// (app/(sitio)/(con-sesion)/mercado/page.tsx).
import { condicionBusqueda } from "@/lib/busqueda-reglas";
import { situacionDeCompra } from "@/lib/compras";
import { disponibilidad } from "@/lib/compras-reglas";
import { obtenerPool } from "@/lib/db";
import { distanciasA, proveedoresCerca } from "@/lib/distancias";
import { urlsDeFotos } from "@/lib/ofertas";
import { enteroPositivo, leerFotosAntiguas, leerPaginacion, redondearCalificacion, respuestaPaginada } from "@/lib/utilidades";
import { escalonesGuardados } from "@/lib/volumen-reglas";

// Filtros opcionales: ?q=texto&categoria=ID&maxKm=30&proveedorId=ID&id=ID
// (q busca cada palabra en el título, la descripción o la categoría, sin acentos ni mayúsculas, y
// pone primero las que tienen más palabras en el título: lib/busqueda-reglas.ts; id trae una sola publicación).
// Con ?pagina=N&porPagina=M responde { datos, total, pagina, porPagina, paginas }.
// Cada oferta trae el nombre de su proveedor, si está verificado y su calificación promedio.
// Con sesión trae además Distancia, desde la ubicación de quien mira; sin sesión va en null
// y maxKm no filtra (no hay desde dónde medir).
// usuarioId: quien mira, o null sin sesión.
export async function listarOfertas(query: URLSearchParams, usuarioId: number | null) {
  const pag = leerPaginacion(query, 12);
  const condiciones: string[] = [];
  const params: unknown[] = [];
  const p = (valor: unknown) => `$${params.push(valor)}`;

  const busqueda = condicionBusqueda(query.get("q"), ["o.titulo_material", "o.descripcion", "c.nombre_categoria"], p);
  if (busqueda) condiciones.push(busqueda.condicion);
  const categoria = enteroPositivo(query.get("categoria"));
  if (categoria) condiciones.push(`o.categoria_id = ${p(categoria)}`);
  const maxKmTexto = query.get("maxKm");
  const maxKm = Number(maxKmTexto);
  if (usuarioId && maxKmTexto !== null && maxKmTexto !== "" && Number.isFinite(maxKm)) {
    condiciones.push(`o.proveedor_id = ANY(${p(await proveedoresCerca(usuarioId, maxKm))}::int[])`);
  }
  const proveedor = enteroPositivo(query.get("proveedorId"));
  if (proveedor) condiciones.push(`o.proveedor_id = ${p(proveedor)}`);
  const unaOferta = enteroPositivo(query.get("id"));
  if (unaOferta) condiciones.push(`o.oferta_id = ${p(unaOferta)}`);
  const where = condiciones.length ? "WHERE " + condiciones.join(" AND ") : "";
  const paramsFiltro = [...params];
  const limite = pag ? `LIMIT ${p(pag.porPagina)} OFFSET ${p(pag.offset)}` : "";

  const pool = obtenerPool();
  const { rows } = await pool.query(
    `SELECT o.oferta_id AS "OfertaID", o.proveedor_id AS "ProveedorID", o.titulo_material AS "TituloMaterial",
            o.descripcion AS "Descripcion", o.precio AS "Precio", o.unidad_medida AS "UnidadMedida",
            EXISTS (SELECT 1 FROM verificaciones_antifraude v
                    WHERE v.usuario_id = o.proveedor_id AND v.estado_final = 'Verificado') AS "ProveedorVerificado",
            d.nombre_departamento AS "Departamento", o.fotos AS "Fotos",
            o.categoria_id AS "CategoriaID", c.nombre_categoria AS "NombreCategoria", o.fecha_publicacion AS "FechaPublicacion",
            COALESCE(pr.nombre_razon_social, 'Proveedor') AS "NombreProveedor",
            cal.promedio AS "CalificacionProveedor", COALESCE(cal.total, 0) AS "TotalCalificaciones",
            o.cantidad_disponible AS "CantidadDisponible", o.agotada AS "Agotada", o.escalones_precio AS "EscalonesPrecio"
     FROM ofertas o
     JOIN categorias_materiales c ON o.categoria_id = c.categoria_id
     LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = o.proveedor_id
     LEFT JOIN departamentos d ON d.departamento_id = pr.departamento_id
     LEFT JOIN (SELECT calificado_id, avg(puntuacion) AS promedio, count(*)::int AS total
                FROM calificaciones GROUP BY calificado_id) cal ON cal.calificado_id = o.proveedor_id
     ${where}
     ORDER BY ${busqueda ? busqueda.orden + ", " : ""}o.fecha_publicacion DESC, o.oferta_id DESC
     ${limite}`,
    params
  );

  const fotosPorOferta = await urlsDeFotos(rows.map((o) => o.OfertaID));
  const distancias = usuarioId ? await distanciasA(usuarioId, rows.map((o) => o.ProveedorID)) : null;
  const compras = await situacionDeCompra(rows.map((o) => o.OfertaID), usuarioId);
  const lista = rows.map((oferta) => ({
    ...oferta,
    Fotos: fotosPorOferta.get(oferta.OfertaID) || leerFotosAntiguas(oferta.Fotos),
    CalificacionProveedor: redondearCalificacion(oferta.CalificacionProveedor),
    TotalCalificaciones: Number(oferta.TotalCalificaciones),
    ...disponibilidad(oferta),
    EscalonesPrecio: escalonesGuardados(oferta.EscalonesPrecio),
    Distancia: distancias?.get(oferta.ProveedorID) ?? null,
    ...compras(oferta.OfertaID),
  }));
  if (!pag) return lista;
  const {
    rows: [{ total }],
  } = await pool.query(
    `SELECT count(*)::int AS total FROM ofertas o JOIN categorias_materiales c ON o.categoria_id = c.categoria_id ${where}`,
    paramsFiltro
  );
  return respuestaPaginada(lista, total, pag);
}
