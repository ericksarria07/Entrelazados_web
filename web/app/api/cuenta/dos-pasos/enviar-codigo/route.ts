// POST /api/cuenta/dos-pasos/enviar-codigo: con el método "correo", manda un código para poder
// desactivar la verificación en dos pasos (como mucho 5 correos por hora).
import { cuentaDosPasos, mandarCodigoCorreo } from "@/lib/dos-pasos";
import { ErrorHttp, json, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const cuenta = await cuentaDosPasos(usuario.id);
  if (cuenta.dos_pasos_metodo !== "correo") throw new ErrorHttp(400, "Tu cuenta no recibe el código por correo.");
  await mandarCodigoCorreo(cuenta, "entrar");
  return json({ success: true, message: `Te enviamos un código a ${cuenta.correo_electronico}.` });
});
