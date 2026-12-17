// PUT /api/cuenta/contrasena { actual, nueva }: cambiar mi contraseña (lib/cambiar-clave.ts).
// Cierra las demás sesiones, deja abierta esta con una cookie nueva y avisa por correo.
import { cookies } from "next/headers";
import { cambiarContrasena } from "@/lib/cambiar-clave";
import { correoConfigurado, enviarAviso, enviarDespues } from "@/lib/correo";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { COOKIE_SESION, exigirSesion, fechasDelToken, firmarToken, opcionesCookieSesion } from "@/lib/sesion";

export const PUT = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { actual, nueva } = await leerCuerpo(req);
  const cuenta = await cambiarContrasena(usuario.id, actual, nueva);
  const token = firmarToken(cuenta);
  (await cookies()).set(COOKIE_SESION, token, opcionesCookieSesion());
  if (correoConfigurado()) {
    enviarDespues("Aviso de contraseña cambiada", cuenta.correo_electronico, () =>
      enviarAviso(cuenta.correo_electronico, {
        asunto: "Cambiaste tu contraseña",
        titulo: "Tu contraseña cambió",
        parrafos: [
          "La contraseña de tu cuenta en EntreLazados se cambió desde Mi perfil. Cerramos las sesiones abiertas en otros dispositivos.",
          "Si no fuiste vos, recuperá tu cuenta con «¿Olvidaste tu contraseña?» en la página para entrar y escribinos.",
        ],
      })
    );
  }
  return json({ success: true, message: "Cambiaste tu contraseña. Cerramos tus sesiones en otros dispositivos.", sesion: fechasDelToken(token) });
});
