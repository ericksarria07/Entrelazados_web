// ==========================================================================
// PÁGINA PÚBLICA DE UNA PUBLICACIÓN (/publicacion/[id])
// Lo que ve cualquiera, con o sin sesión, al abrir el enlace de una publicación. Solo
// muestra las de proveedores activos: una cuenta suspendida o eliminada no se comparte.
// ==========================================================================
import { disponibilidad } from "@/lib/compras-reglas";
import { situacionDeCompra } from "@/lib/compras";
import { obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { urlsDeFotos } from "@/lib/ofertas";
import { enteroPositivo, leerFotosAntiguas, redondearCalificacion } from "@/lib/utilidades";
import { escalonesGuardados } from "@/lib/volumen-reglas";

export type Publicacion = Awaited<ReturnType<typeof publicacionPublica>>;

export async function publicacionPublica(idTexto: unknown, usuarioId: number | null) {
  const id = enteroPositivo(idTexto);
  if (!id) throw new ErrorHttp(404, "Esta publicación no existe o ya no está disponible.");
  const {
    rows: [o],
  } = await obtenerPool().query(
    `SELECT o.oferta_id, o.proveedor_id, o.titulo_material, o.descripcion, o.precio, o.unidad_medida,
            o.fecha_publicacion, o.fotos, o.categoria_id, c.nombre_categoria,
            o.cantidad_disponible AS "CantidadDisponible", o.agotada AS "Agotada", o.escalones_precio,
            COALESCE(pr.nombre_razon_social, 'Proveedor') AS nombre_proveedor, pr.foto_perfil_url, d.nombre_departamento,
            EXISTS (SELECT 1 FROM verificaciones_antifraude v
                    WHERE v.usuario_id = o.proveedor_id AND v.estado_final = 'Verificado') AS verificado,
            (SELECT avg(puntuacion) FROM calificaciones WHERE calificado_id = o.proveedor_id) AS promedio,
            (SELECT count(*)::int FROM calificaciones WHERE calificado_id = o.proveedor_id) AS total_calificaciones,
            (SELECT s.subasta_id FROM subastas s
              WHERE s.oferta_id = o.oferta_id AND s.estado = 'Activa' AND s.fecha_fin > now() LIMIT 1) AS subasta_id
     FROM ofertas o
     JOIN usuarios u ON u.usuario_id = o.proveedor_id AND u.estado_cuenta = 'Activo'
     JOIN categorias_materiales c ON c.categoria_id = o.categoria_id
     LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = o.proveedor_id
     LEFT JOIN departamentos d ON d.departamento_id = pr.departamento_id
     WHERE o.oferta_id = $1`,
    [id]
  );
  if (!o) throw new ErrorHttp(404, "Esta publicación no existe o ya no está disponible.");
  const [fotos, compras] = await Promise.all([urlsDeFotos([id]), situacionDeCompra([id], usuarioId)]);
  return {
    id,
    proveedorId: Number(o.proveedor_id),
    titulo: o.titulo_material as string,
    descripcion: (o.descripcion as string | null) ?? null,
    precio: Number(o.precio),
    unidad: o.unidad_medida as string,
    escalones: escalonesGuardados(o.escalones_precio),
    publicada: o.fecha_publicacion as Date,
    categoriaId: Number(o.categoria_id),
    categoria: o.nombre_categoria as string,
    fotos: fotos.get(id) || leerFotosAntiguas(o.fotos),
    proveedor: o.nombre_proveedor as string,
    fotoProveedor: (o.foto_perfil_url as string | null) ?? null,
    departamento: (o.nombre_departamento as string | null) ?? null,
    verificado: !!o.verificado,
    calificacion: redondearCalificacion(o.promedio),
    totalCalificaciones: Number(o.total_calificaciones),
    subastaId: o.subasta_id === null ? null : Number(o.subasta_id),
    ...disponibilidad(o),
    ...compras(id),
  };
}

// Para el sitemap: las publicaciones de proveedores activos, las más nuevas primero
export async function listarPublicaciones(): Promise<{ id: number; fecha: Date }[]> {
  const { rows } = await obtenerPool().query<{ id: number; fecha: Date }>(
    `SELECT o.oferta_id AS id, o.fecha_publicacion AS fecha
     FROM ofertas o JOIN usuarios u ON u.usuario_id = o.proveedor_id AND u.estado_cuenta = 'Activo'
     ORDER BY o.fecha_publicacion DESC
     LIMIT 5000`
  );
  return rows;
}
