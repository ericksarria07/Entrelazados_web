// PUT /api/admin/usuarios/[id]/verificar: dar por confirmado el correo (si no le llega el enlace)
import { autorDe, registrar } from "@/lib/bitacora";
import { enTransaccion } from "@/lib/db";
import { ErrorHttp, json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/admin/usuarios/[id]/verificar">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  if (!usuarioId) throw new ErrorHttp(404, "Usuario no encontrado.");
  await enTransaccion(async (c) => {
    const r = await c.query(
      "UPDATE usuarios SET correo_verificado = true, token_verificacion = NULL, expiracion_verificacion = NULL WHERE usuario_id = $1 AND eliminada_en IS NULL",
      [usuarioId]
    );
    if (!r.rowCount) throw new ErrorHttp(404, "Usuario no encontrado.");
    await registrar(c, autorDe(req, admin), { accion: "usuario_confirmar_correo", objetivo: "Usuario", objetivoId: usuarioId, usuarioId });
  });
  return json({ success: true, message: "Correo marcado como confirmado. La cuenta ya puede iniciar sesión." });
});
