// POST /api/login/codigo/reenviar: otro código por correo durante el segundo paso (solo para
// cuentas con el método "correo"). Como mucho 5 correos por hora por cuenta.
import { cookies } from "next/headers";
import { COOKIE_DOS_PASOS, leerDesafio, mandarCodigoCorreo } from "@/lib/dos-pasos";
import { ErrorHttp, json, ruta } from "@/lib/http";
import { cuentaParaEntrar } from "@/lib/inicio-sesion";

export const POST = ruta(async () => {
  const desafio = leerDesafio((await cookies()).get(COOKIE_DOS_PASOS)?.value);
  const cuenta = desafio ? await cuentaParaEntrar("id", desafio.id) : undefined;
  if (!desafio || !cuenta || cuenta.version_sesion !== desafio.v) {
    throw new ErrorHttp(401, "Pasó el tiempo para escribir el código. Vuelve a escribir tu correo y contraseña.", { reiniciar: true });
  }
  if (cuenta.dos_pasos_metodo !== "correo") throw new ErrorHttp(400, "Tu cuenta usa una app para el código, no el correo.");
  await mandarCodigoCorreo(cuenta, "entrar");
  return json({ message: "Te enviamos un código nuevo. Revisa también la carpeta de Spam." });
});
