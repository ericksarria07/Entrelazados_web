// ==========================================================================
// CAMBIAR LA CONTRASEÑA CON LA SESIÓN ABIERTA (Mi perfil).
// Pide la actual (los intentos fallidos cuentan en el límite "clave", el mismo de eliminar la
// cuenta), guarda la nueva y cierra las demás sesiones (version_sesion + 1). La sesión de
// quien la cambió sigue: la ruta le entrega una cookie nueva.
// ==========================================================================
import bcrypt from "bcryptjs";
import { rondasBcrypt } from "@/lib/config";
import { LARGO_MAXIMO_BCRYPT, LARGO_MINIMO_CONTRASENA, contrasenaCoincide } from "@/lib/cuentas";
import { obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { limite } from "@/lib/limites";

export type CuentaCambiada = { usuario_id: number; tipo_rol: string; version_sesion: number; correo_electronico: string };

// Revisa la contraseña de la cuenta con la sesión abierta. Los fallos cuentan en el límite "clave".
// 403 y no 401: la sesión sigue siendo válida (con 401 la página la cerraría).
export async function comprobarContrasena(usuarioId: number, contrasena: unknown, campo = "contrasena"): Promise<string> {
  if (typeof contrasena !== "string" || !contrasena) throw new ErrorHttp(400, "Escribe tu contraseña.", { campo });
  const intentos = limite("clave", `u${usuarioId}`);
  await intentos.comprobar();
  const {
    rows: [guardada],
  } = await obtenerPool().query<{ contrasena_hash: string }>("SELECT contrasena_hash FROM usuarios WHERE usuario_id = $1", [usuarioId]);
  if (!guardada || !(await contrasenaCoincide(contrasena, guardada.contrasena_hash))) {
    await intentos.sumarFallo();
    throw new ErrorHttp(403, "Tu contraseña no es correcta.", { campo });
  }
  return guardada.contrasena_hash;
}

export async function cambiarContrasena(usuarioId: number, actual: unknown, nueva: unknown): Promise<CuentaCambiada> {
  if (typeof actual !== "string" || !actual) throw new ErrorHttp(400, "Escribe tu contraseña actual.", { campo: "actual" });
  if (typeof nueva !== "string" || nueva.length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorHttp(400, `La contraseña nueva debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres.`, { campo: "nueva" });
  }
  if (Buffer.byteLength(nueva, "utf8") > LARGO_MAXIMO_BCRYPT) {
    throw new ErrorHttp(400, "La contraseña nueva es demasiado larga (máximo 72 caracteres).", { campo: "nueva" });
  }
  const intentos = limite("clave", `u${usuarioId}`);
  await intentos.comprobar();
  const pool = obtenerPool();
  const {
    rows: [guardada],
  } = await pool.query<{ contrasena_hash: string }>("SELECT contrasena_hash FROM usuarios WHERE usuario_id = $1", [usuarioId]);
  if (!guardada || !(await contrasenaCoincide(actual, guardada.contrasena_hash))) {
    await intentos.sumarFallo();
    // 403 y no 401: la sesión sigue siendo válida
    throw new ErrorHttp(403, "Tu contraseña actual no es correcta.", { campo: "actual" });
  }
  if (await contrasenaCoincide(nueva, guardada.contrasena_hash)) {
    throw new ErrorHttp(400, "La contraseña nueva es igual a la actual.", { campo: "nueva" });
  }
  const {
    rows: [cuenta],
  } = await pool.query<CuentaCambiada>(
    `UPDATE usuarios SET contrasena_hash = $1, version_sesion = version_sesion + 1,
            token_recuperacion = NULL, expiracion_token = NULL
     WHERE usuario_id = $2 RETURNING usuario_id, tipo_rol, version_sesion, correo_electronico`,
    [await bcrypt.hash(nueva, rondasBcrypt), usuarioId]
  );
  return cuenta;
}
