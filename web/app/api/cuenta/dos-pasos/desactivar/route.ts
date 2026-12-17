// POST /api/cuenta/dos-pasos/desactivar { contrasena, codigo }: quita la verificación en dos pasos.
// Pide la contraseña y un código (de la app, del correo o de respaldo). Cierra las demás sesiones,
// deja esta abierta con una cookie nueva y avisa por correo.
import { cookies } from "next/headers";
import { correoConfigurado, enviarAviso, enviarDespues } from "@/lib/correo";
import { desactivar } from "@/lib/dos-pasos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { COOKIE_SESION, exigirSesion, fechasDelToken, firmarToken, opcionesCookieSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { contrasena, codigo } = await leerCuerpo(req);
  const cuenta = await desactivar(usuario.id, contrasena, codigo);
  const token = firmarToken(cuenta);
  (await cookies()).set(COOKIE_SESION, token, opcionesCookieSesion());
  if (correoConfigurado()) {
    enviarDespues("Aviso de dos pasos desactivada", cuenta.correo_electronico, () =>
      enviarAviso(cuenta.correo_electronico, {
        asunto: "Desactivaste la verificación en dos pasos",
        titulo: "Verificación en dos pasos desactivada",
        parrafos: [
          "Desde ahora, para entrar a EntreLazados basta tu contraseña. Cerramos las sesiones abiertas en otros dispositivos.",
          "Si no fuiste vos, cambiá tu contraseña y escribinos.",
        ],
      })
    );
  }
  return json({ success: true, sesion: fechasDelToken(token), message: "Desactivaste la verificación en dos pasos." });
});
