// /api/ofertas (de rutas/ofertas.js)
//   GET   lista pública, con filtros y paginación
//   POST  publicar (proveedor), con hasta 5 fotos; abre su lote en subasta (7 días), salvo con subasta = false
import { condicionBusqueda } from "@/lib/busqueda-reglas";
import { situacionDeCompra } from "@/lib/compras";
import { urlPublica } from "@/lib/config";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { distanciasA, proveedoresCerca } from "@/lib/distancias";
import { avisarNuevaPublicacion } from "@/lib/favoritos";
import { borrarFotos, guardarFotos, leerArchivos, revisarArchivos, validarFotos } from "@/lib/fotos";
import { ErrorHttp, conRespaldo, json, leerFormulario, ruta } from "@/lib/http";
import { disponibilidad, leerDisponible } from "@/lib/compras-reglas";
import { insertarSubasta, quiereSubasta, traducirErrorCategoria, urlsDeFotos, validarOferta } from "@/lib/ofertas";
import { limite } from "@/lib/limites";
import { escalonesGuardados, leerEscalones } from "@/lib/volumen-reglas";
import { type Usuario, exigirRoles, exigirSesion, traeSesion } from "@/lib/sesion";
import { aTodos } from "@/lib/tiempo-real";
import {
  enteroPositivo,
  leerFotosAntiguas,
  leerPaginacion,
  redondearCalificacion,
  respuestaPaginada,
} from "@/lib/utilidades";

// Filtros opcionales: ?q=texto&categoria=ID&maxKm=30&proveedorId=ID&id=ID
// (q busca cada palabra en el título, la descripción o la categoría, sin acentos ni mayúsculas, y
// pone primero las que tienen más palabras en el título: lib/busqueda-reglas.ts; id trae una sola publicación).
// Con ?pagina=N&porPagina=M responde { datos, total, pagina, porPagina, paginas }.
// Cada oferta trae el nombre de su proveedor, si está verificado y su calificación promedio.
// Con sesión trae además Distancia, desde la ubicación de quien mira; sin sesión va en null
// y maxKm no filtra (no hay desde dónde medir).
export const GET = conRespaldo([], async (req) => {
  const query = new URL(req.url).searchParams;
  // La lista es pública: una sesión vencida cuenta como no tener sesión
  let usuario: Usuario | null = null;
  if (traeSesion(req)) {
    usuario = await exigirSesion(req).catch((err) => {
      if (err instanceof ErrorHttp && err.status < 500) return null;
      throw err;
    });
  }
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
  if (usuario && maxKmTexto !== null && maxKmTexto !== "" && Number.isFinite(maxKm)) {
    condiciones.push(`o.proveedor_id = ANY(${p(await proveedoresCerca(usuario.id, maxKm))}::int[])`);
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
  const distancias = usuario ? await distanciasA(usuario.id, rows.map((o) => o.ProveedorID)) : null;
  const compras = await situacionDeCompra(rows.map((o) => o.OfertaID), usuario?.id ?? null);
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
  if (!pag) return json(lista);
  const {
    rows: [{ total }],
  } = await pool.query(
    `SELECT count(*)::int AS total FROM ofertas o JOIN categorias_materiales c ON o.categoria_id = c.categoria_id ${where}`,
    paramsFiltro
  );
  return json(respuestaPaginada(lista, total, pag));
});

// PUBLICAR. Acepta JSON (sin fotos) o multipart/form-data con hasta 5 archivos en "fotos".
export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "proveedor");
  await limite("fotos", `u${usuario.id}`).consumir();
  // El proveedor es SIEMPRE el usuario de la sesión, nunca el que envíe el navegador
  const proveedorId = usuario.id;
  const { campos, archivos } = await leerFormulario(req);
  const errorArchivos = revisarArchivos(archivos);
  if (errorArchivos) throw new ErrorHttp(400, errorArchivos);
  const datos = validarOferta(campos);
  if ("error" in datos) throw new ErrorHttp(400, datos.error);
  const cantidad = leerDisponible(campos.cantidadDisponible);
  if ("error" in cantidad) throw new ErrorHttp(400, cantidad.error);
  const volumen = leerEscalones(campos.escalones, datos.precio);
  if ("error" in volumen) throw new ErrorHttp(400, volumen.error, { campo: "escalones" });
  const conSubasta = quiereSubasta(campos.subasta);
  const fotos = await leerArchivos(archivos);
  const errorFotos = validarFotos(fotos);
  if (errorFotos) throw new ErrorHttp(400, errorFotos);

  // Primero se guardan los archivos; si la base de datos falla, se borran
  const urls = await guardarFotos(fotos);
  let ofertaId: number;
  try {
    ofertaId = await enTransaccion(async (c) => {
      const {
        rows: [oferta],
      } = await c.query(
        `INSERT INTO ofertas (proveedor_id, titulo_material, descripcion, categoria_id, precio, unidad_medida, distancia_simulada_km,
                             cantidad_disponible, escalones_precio)
         VALUES ($1, $2, $3, $4, $5, $6, 0, $7, $8::jsonb) RETURNING oferta_id`,
        [proveedorId, datos.titulo, datos.descripcion, datos.categoriaId, datos.precio, datos.unidad, cantidad.disponible ?? null,
         JSON.stringify(volumen.escalones ?? [])]
      );
      if (urls.length > 0) {
        await c.query(
          `INSERT INTO fotos_ofertas (oferta_id, foto_url, es_principal)
           SELECT $1, u, o = 1 FROM unnest($2::text[]) WITH ORDINALITY AS x(u, o)`,
          [oferta.oferta_id, urls]
        );
      }
      if (conSubasta) {
        await insertarSubasta(c, {
          proveedorId,
          ofertaId: oferta.oferta_id,
          categoriaId: datos.categoriaId,
          titulo: datos.titulo,
          precioBase: datos.precio,
        });
      }
      return oferta.oferta_id as number;
    });
  } catch (err) {
    await borrarFotos(urls);
    throw traducirErrorCategoria(err);
  }
  if (conSubasta) aTodos("subastas:cambio", { motivo: "nueva" });
  // Alertas de búsqueda: después de responder (nunca hacen fallar la publicación)
  avisarNuevaPublicacion(
    { ofertaId, proveedorId, titulo: datos.titulo, descripcion: datos.descripcion, categoriaId: datos.categoriaId, precio: datos.precio },
    urlPublica(req)
  );
  return json({
    message: conSubasta ? "¡Material publicado y lote en subasta activo exitosamente!" : "¡Material publicado exitosamente!",
    ofertaId,
    fotos: urls,
  });
});
