// PUT /api/admin/usuarios/[id]/verificacion  { verificado: true | false }
// Da o quita la insignia "Verificado" de un proveedor: la que sale en sus publicaciones.
// No confundir con /verificar, que solo da por confirmado el correo.
import { obtenerPool } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/admin/usuarios/[id]/verificacion">>(async (req, ctx) => {
  await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  const { verificado } = await leerCuerpo(req);
  if (typeof verificado !== "boolean") throw new ErrorHttp(400, "Indica si el proveedor queda verificado o no.");
  const pool = obtenerPool();
  const usuario = usuarioId
    ? (await pool.query<{ tipo_rol: string }>("SELECT tipo_rol FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL", [usuarioId])).rows[0]
    : undefined;
  if (!usuario) throw new ErrorHttp(404, "Usuario no encontrado.");
  if (usuario.tipo_rol.toLowerCase() !== "proveedor") throw new ErrorHttp(400, "Solo se verifica a los proveedores.");
  await pool.query(
    `INSERT INTO verificaciones_antifraude (usuario_id, estado_final) VALUES ($1, $2)
     ON CONFLICT (usuario_id) DO UPDATE SET estado_final = EXCLUDED.estado_final`,
    [usuarioId, verificado ? "Verificado" : "Pendiente"]
  );
  return json({
    success: true,
    message: verificado ? "Proveedor verificado: sus publicaciones muestran la insignia." : "Se quitó la verificación del proveedor.",
  });
});
