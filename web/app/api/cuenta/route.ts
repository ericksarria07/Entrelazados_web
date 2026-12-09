// DELETE /api/cuenta { contrasena }: eliminar mi cuenta (lib/eliminar-cuenta.ts). Cierra la sesión
// y manda una confirmación al correo que tenía la cuenta.
import { cookies } from "next/headers";
import { correoConfigurado, enviarAviso } from "@/lib/correo";
import { eliminarCuenta } from "@/lib/eliminar-cuenta";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { COOKIE_SESION, exigirSesion, opcionesCookieSesion } from "@/lib/sesion";
import { after } from "next/server";

export const DELETE = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const correo = await eliminarCuenta(usuario, (await leerCuerpo(req)).contrasena);
  (await cookies()).set(COOKIE_SESION, "", opcionesCookieSesion(0));
  if (correoConfigurado()) {
    // Sin enviarDespues: escribe la dirección en el log, y esta cuenta ya no existe
    after(() =>
      enviarAviso(correo, {
        asunto: "Tu cuenta fue eliminada",
        titulo: "Eliminamos tu cuenta",
        parrafos: [
          "Borramos tu perfil, tus publicaciones y tus datos de contacto de EntreLazados, como pediste.",
          "Los tratos, mensajes y calificaciones que compartiste con otras personas se conservan sin tu nombre.",
          "Puedes volver a registrarte con este correo cuando quieras.",
        ],
      }).catch((err) => console.error("⚠️ Confirmación de cuenta eliminada no enviada:", (err as Error).message))
    );
  }
  return json({ success: true, message: "Tu cuenta se eliminó." });
});
