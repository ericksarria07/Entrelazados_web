// PUT /api/admin/usuarios/[id]/verificacion  { verificado: true | false }
// Da o quita la insignia "Verificado" de un proveedor: la que sale en sus publicaciones.
// No confundir con /verificar, que solo da por confirmado el correo. Es la forma manual: la de los
// documentos que manda el proveedor está en /api/admin/verificaciones (lib/verificacion.ts). Al quitarla,
// una verificación que esperaba revisión deja de esperar (el proveedor puede mandar documentos otra vez).
import { autorDe, registrar } from "@/lib/bitacora";
import { enTransaccion } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/admin/usuarios/[id]/verificacion">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  const { verificado } = await leerCuerpo(req);
  if (typeof verificado !== "boolean") throw new ErrorHttp(400, "Indica si el proveedor queda verificado o no.");
  await enTransaccion(async (c) => {
    const {
      rows: [usuario],
    } = usuarioId
      ? await c.query<{ tipo_rol: string; antes: string | null }>(
          `SELECT u.tipo_rol, v.estado_final AS antes FROM usuarios u LEFT JOIN verificaciones_antifraude v ON v.usuario_id = u.usuario_id
           WHERE u.usuario_id = $1 AND u.eliminada_en IS NULL FOR UPDATE OF u`,
          [usuarioId]
        )
      : { rows: [] };
    if (!usuario) throw new ErrorHttp(404, "Usuario no encontrado.");
    if (usuario.tipo_rol.toLowerCase() !== "proveedor") throw new ErrorHttp(400, "Solo se verifica a los proveedores.");
    await c.query(
      `INSERT INTO verificaciones_antifraude (usuario_id, estado_final, revisada_en, revisada_por) VALUES ($1, $2, now(), $3)
       ON CONFLICT (usuario_id) DO UPDATE SET estado_final = EXCLUDED.estado_final, revisada_en = now(), revisada_por = $3,
         motivo_rechazo = NULL, enviada_en = CASE WHEN EXCLUDED.estado_final = 'Pendiente' THEN NULL ELSE verificaciones_antifraude.enviada_en END,
         fecha_actualizacion = now()`,
      [usuarioId, verificado ? "Verificado" : "Pendiente", admin.id]
    );
    await registrar(c, autorDe(req, admin), {
      accion: "usuario_insignia",
      objetivo: "Usuario",
      objetivoId: usuarioId,
      usuarioId,
      detalle: { antes: usuario.antes ?? "Pendiente", despues: verificado ? "Verificado" : "Pendiente" },
    });
  });
  return json({
    success: true,
    message: verificado ? "Proveedor verificado: sus publicaciones muestran la insignia." : "Se quitó la verificación del proveedor.",
  });
});
