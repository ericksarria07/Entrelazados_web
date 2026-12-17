// PUT /api/admin/usuarios/[id]/correo { correo }: corregir un correo mal escrito (p. ej. "erick@gmail").
// El administrador lo confirma con la persona, así que la cuenta queda verificada. Queda en la bitácora
// con el correo de antes y el nuevo.
import { autorDe, registrar } from "@/lib/bitacora";
import { enTransaccion } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { REGEX_EMAIL, enteroPositivo, textoLimpio } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/admin/usuarios/[id]/correo">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  const correoNuevo = textoLimpio((await leerCuerpo(req)).correo);
  if (!REGEX_EMAIL.test(correoNuevo) || correoNuevo.length > 100) {
    throw new ErrorHttp(400, "Escribí un correo válido con su dominio completo (ejemplo: usuario@gmail.com).");
  }
  if (!usuarioId) throw new ErrorHttp(404, "Usuario no encontrado.");
  try {
    await enTransaccion(async (c) => {
      const {
        rows: [antes],
      } = await c.query<{ correo_electronico: string }>(
        "SELECT correo_electronico FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL FOR UPDATE",
        [usuarioId]
      );
      if (!antes) throw new ErrorHttp(404, "Usuario no encontrado.");
      await c.query(
        `UPDATE usuarios SET correo_electronico = $1, correo_verificado = true, token_verificacion = NULL, expiracion_verificacion = NULL
         WHERE usuario_id = $2`,
        [correoNuevo, usuarioId]
      );
      await registrar(c, autorDe(req, admin), {
        accion: "usuario_correo",
        objetivo: "Usuario",
        objetivoId: usuarioId,
        usuarioId,
        detalle: { antes: antes.correo_electronico, despues: correoNuevo },
      });
    });
  } catch (err) {
    if ((err as { code?: string }).code === "23505") throw new ErrorHttp(409, "Ese correo ya lo usa otra cuenta.");
    throw err;
  }
  return json({ success: true, message: `Correo actualizado a ${correoNuevo}. La persona ya puede iniciar sesión con él.` });
});
