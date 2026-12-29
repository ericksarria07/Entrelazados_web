// /api/ofertas (de rutas/ofertas.js)
//   GET   lista pública, con filtros y paginación
//   POST  publicar (proveedor), con hasta 5 fotos; abre su lote en subasta (7 días), salvo con subasta = false
import { urlPublica } from "@/lib/config";
import { enTransaccion } from "@/lib/db";
import { avisarNuevaPublicacion } from "@/lib/favoritos";
import { borrarFotos, guardarFotos, leerArchivos, revisarArchivos, validarFotos } from "@/lib/fotos";
import { ErrorHttp, conRespaldo, json, leerFormulario, ruta } from "@/lib/http";
import { leerDisponible } from "@/lib/compras-reglas";
import { insertarSubasta, quiereSubasta, traducirErrorCategoria, validarOferta } from "@/lib/ofertas";
import { limite } from "@/lib/limites";
import { listarOfertas } from "@/lib/lista-ofertas";
import { leerEscalones } from "@/lib/volumen-reglas";
import { type Usuario, exigirRoles, exigirSesion, traeSesion } from "@/lib/sesion";
import { aTodos } from "@/lib/tiempo-real";

// Filtros y forma de la respuesta: lib/lista-ofertas.ts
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
  return json(await listarOfertas(query, usuario?.id ?? null));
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
