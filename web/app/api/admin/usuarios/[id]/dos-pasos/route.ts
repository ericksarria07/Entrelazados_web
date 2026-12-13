// DELETE /api/admin/usuarios/[id]/dos-pasos: el administrador le quita la verificación en dos
// pasos a una cuenta (soporte: perdió el teléfono, el correo y los códigos de respaldo).
// Cierra todas sus sesiones y le avisa por correo.
import { autorDe } from "@/lib/bitacora";
import { correoConfigurado, enviarAviso, enviarDespues } from "@/lib/correo";
import { obtenerPool } from "@/lib/db";
import { quitar } from "@/lib/dos-pasos";
import { ErrorHttp, json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const DELETE = ruta<RouteContext<"/api/admin/usuarios/[id]/dos-pasos">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  if (!usuarioId) throw new ErrorHttp(404, "Usuario no encontrado.");
  const {
    rows: [fila],
  } = await obtenerPool().query<{ dos_pasos_metodo: string | null }>(
    "SELECT dos_pasos_metodo FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL",
    [usuarioId]
  );
  if (!fila) throw new ErrorHttp(404, "Usuario no encontrado.");
  if (!fila.dos_pasos_metodo) throw new ErrorHttp(409, "Esa cuenta no tiene la verificación en dos pasos.");
  const cuenta = await quitar(usuarioId, autorDe(req, admin));
  if (correoConfigurado()) {
    enviarDespues("Aviso de dos pasos quitada por el admin", cuenta.correo_electronico, () =>
      enviarAviso(cuenta.correo_electronico, {
        asunto: "Quitamos la verificación en dos pasos de tu cuenta",
        titulo: "Verificación en dos pasos quitada",
        parrafos: [
          "Un administrador de EntreLazados quitó la verificación en dos pasos de tu cuenta, como pediste. Ahora basta tu contraseña para entrar.",
          "Puedes volver a activarla en Mi perfil. Si no lo pediste, cambia tu contraseña y escríbenos.",
        ],
      })
    );
  }
  return json({ success: true, message: "Verificación en dos pasos quitada. Se cerraron sus sesiones." });
});
