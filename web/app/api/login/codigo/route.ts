// POST /api/login/codigo { codigo }: segundo paso de la verificación en dos pasos (lib/dos-pasos.ts).
// Llega después de que /api/login aceptó la contraseña y dejó la cookie "dos_pasos" (10 minutos).
// Acepta el código de la app, el que llegó por correo o uno de respaldo. Si es correcto abre la
// sesión igual que /api/login. Los errores cuentan en el límite "codigoDosPasos" (5 cada 15
// minutos por cuenta); al pasarse, el desafío se borra y hay que volver a poner la contraseña.
import { cookies } from "next/headers";
import { COOKIE_DOS_PASOS, codigosRestantes, exigirSegundoPaso, leerDesafio, opcionesCookieDesafio } from "@/lib/dos-pasos";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { abrirSesion, cuentaParaEntrar } from "@/lib/inicio-sesion";
import { estaSuspendida } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const almacen = await cookies();
  const desafio = leerDesafio(almacen.get(COOKIE_DOS_PASOS)?.value);
  const vencido = new ErrorHttp(401, "Pasó el tiempo para escribir el código. Vuelve a escribir tu correo y contraseña.", { reiniciar: true });
  if (!desafio) throw vencido;
  const cuenta = await cuentaParaEntrar("id", desafio.id);
  // La contraseña cambió, la cuenta se suspendió o ya no tiene dos pasos: se empieza de nuevo
  if (
    !cuenta ||
    cuenta.version_sesion !== desafio.v ||
    !cuenta.dos_pasos_metodo ||
    estaSuspendida(cuenta) ||
    cuenta.correo_verificado === false
  ) {
    almacen.set(COOKIE_DOS_PASOS, "", opcionesCookieDesafio(0));
    throw vencido;
  }

  const { codigo } = await leerCuerpo(req);
  let resultado;
  try {
    resultado = await exigirSegundoPaso(cuenta, codigo);
  } catch (err) {
    // Con el límite alcanzado, este desafío ya no sirve
    if (err instanceof ErrorHttp && err.status === 429) almacen.set(COOKIE_DOS_PASOS, "", opcionesCookieDesafio(0));
    throw err;
  }

  almacen.set(COOKIE_DOS_PASOS, "", opcionesCookieDesafio(0));
  const datos = await abrirSesion(cuenta);
  if (resultado !== "respaldo") return json(datos);
  const quedan = await codigosRestantes(cuenta.usuario_id);
  return json({ ...datos, codigosRestantes: quedan });
});
