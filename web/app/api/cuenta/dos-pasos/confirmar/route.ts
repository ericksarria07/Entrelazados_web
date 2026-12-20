// POST /api/cuenta/dos-pasos/confirmar { codigo }: activa la verificación en dos pasos.
// Devuelve los 8 códigos de respaldo (única vez que se ven), cierra las demás sesiones y deja
// esta abierta con una cookie nueva. Avisa por correo.
import { cookies } from "next/headers";
import { correoConfigurado, enviarAviso, enviarDespues } from "@/lib/correo";
import { confirmarActivacion } from "@/lib/dos-pasos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { COOKIE_SESION, exigirSesion, fechasDelToken, firmarToken, opcionesCookieSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { codigo } = await leerCuerpo(req);
  const { cuenta, codigos } = await confirmarActivacion(usuario.id, codigo);
  const token = firmarToken(cuenta);
  (await cookies()).set(COOKIE_SESION, token, opcionesCookieSesion());
  if (correoConfigurado()) {
    enviarDespues("Aviso de dos pasos activada", cuenta.correo_electronico, () =>
      enviarAviso(cuenta.correo_electronico, {
        asunto: "Activaste la verificación en dos pasos",
        titulo: "Verificación en dos pasos activada",
        parrafos: [
          "Desde ahora, al entrar a EntreLazados te pediremos un código además de tu contraseña. Cerramos las sesiones abiertas en otros dispositivos.",
          "Si no fuiste vos, cambiá tu contraseña y escribinos.",
        ],
      })
    );
  }
  return json({ success: true, codigos, sesion: fechasDelToken(token), message: "Activaste la verificación en dos pasos." });
});
