// ==========================================================================
// VERIFICACIÓN EN DOS PASOS (opcional, se activa en Mi perfil)
//
// Cada persona elige cómo recibir el segundo código:
//   app     código de 6 dígitos de una app (Google Authenticator, Authy...), TOTP. El secreto
//           queda en usuarios.dos_pasos_secreto; dos_pasos_ultimo_paso impide usar dos veces
//           el mismo código.
//   correo  código de 6 dígitos que llega por correo al entrar (vence en 10 minutos).
// Además, 8 códigos de respaldo de un solo uso (codigos_recuperacion) por si se pierde el
// teléfono o el correo. Todos los códigos se guardan con hash, nunca en claro.
//
// Al entrar: /api/login revisa la contraseña y, si la cuenta tiene dos pasos, NO abre la sesión:
// deja la cookie "dos_pasos" (un JWT de 10 minutos firmado con OTRA llave que la sesión, para que
// nunca sirva como sesión) y /api/login/codigo abre la sesión al recibir un código correcto.
// Reglas puras (TOTP, formatos): lib/dos-pasos-reglas.ts.
// ==========================================================================
import { type Autor, registrar } from "@/lib/bitacora";
import { createHmac } from "node:crypto";
import jwt from "jsonwebtoken";
import type { PoolClient } from "pg";
import QRCode from "qrcode";
import { comprobarContrasena } from "@/lib/cambiar-clave";
import { jwtSecreto } from "@/lib/config";
import { correoConfigurado, enviarAviso } from "@/lib/correo";
import { hashToken } from "@/lib/cuentas";
import { enTransaccion, obtenerPool } from "@/lib/db";
import {
  codigoCorreo,
  enlaceOtpauth,
  limpiarCodigo,
  normalizarRespaldo,
  nuevoSecreto,
  nuevosCodigosRespaldo,
  pareceRespaldo,
  verificarTotp,
} from "@/lib/dos-pasos-reglas";
import { ErrorHttp } from "@/lib/http";
import { limite } from "@/lib/limites";
import { esRolAdmin } from "@/lib/sesion";

// Para los administradores es obligatoria: no la pueden desactivar ellos mismos
const esObligatoria = (cuenta: { tipo_rol: string | null }) => esRolAdmin((cuenta.tipo_rol ?? "").toLowerCase());

export type Metodo = "app" | "correo";
export const METODOS: readonly Metodo[] = ["app", "correo"];
export const esMetodo = (valor: unknown): valor is Metodo => METODOS.includes(valor as Metodo);

export const COOKIE_DOS_PASOS = "dos_pasos";
const DURACION_DESAFIO = 10 * 60; // segundos para escribir el código después de la contraseña
const MINUTOS_CODIGO = 10;
const INTENTOS_POR_CODIGO = 5;

// Cuenta tal como la necesita la verificación
export type CuentaDosPasos = {
  usuario_id: number;
  correo_electronico: string;
  dos_pasos_metodo: Metodo | null;
  dos_pasos_secreto: string | null;
  dos_pasos_ultimo_paso: number | null;
};

export type CuentaSesion = { usuario_id: number; tipo_rol: string; version_sesion: number; correo_electronico: string };

// ---------- Desafío (entre la contraseña y el código) ----------

// Llave propia, derivada de JWT_SECRET: un token de desafío nunca pasa como sesión
const llaveDesafio = () => createHmac("sha256", jwtSecreto()).update("entrelazados:dos-pasos").digest("hex");

export function firmarDesafio(cuenta: { usuario_id: number; version_sesion: number }): string {
  return jwt.sign({ id: cuenta.usuario_id, v: cuenta.version_sesion, p: "2fa" }, llaveDesafio(), { expiresIn: DURACION_DESAFIO });
}

export function leerDesafio(token: string | undefined | null): { id: number; v: number } | null {
  if (!token) return null;
  try {
    const datos = jwt.verify(token, llaveDesafio()) as jwt.JwtPayload;
    if (datos.p !== "2fa") return null;
    return { id: Number(datos.id), v: Number(datos.v ?? 0) };
  } catch {
    return null;
  }
}

// Solo la ve /api/login/... (path): ninguna otra ruta la recibe
export function opcionesCookieDesafio(maxAge = DURACION_DESAFIO) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV !== "development",
    sameSite: "strict" as const,
    path: "/api/login",
    maxAge,
  };
}

// ---------- Códigos por correo ----------

const hashCodigo = (usuarioId: number, codigo: string) => hashToken(`${usuarioId}:${codigo}`);

type Proposito = "entrar" | "activar";

async function guardarCodigo(usuarioId: number, proposito: Proposito, secretoPendiente: string | null = null): Promise<string> {
  const codigo = codigoCorreo();
  await enTransaccion(async (c) => {
    await c.query("DELETE FROM codigos_dos_pasos WHERE usuario_id = $1 AND proposito = $2", [usuarioId, proposito]);
    await c.query(
      `INSERT INTO codigos_dos_pasos (usuario_id, proposito, codigo_hash, secreto_pendiente, vence)
       VALUES ($1, $2, $3, $4, now() + $5 * interval '1 minute')`,
      [usuarioId, proposito, hashCodigo(usuarioId, codigo), secretoPendiente, MINUTOS_CODIGO]
    );
  });
  return codigo;
}

function enviarCodigo(destino: string, codigo: string, proposito: Proposito) {
  return enviarAviso(destino, {
    asunto: `Tu código de EntreLazados: ${codigo}`,
    titulo: proposito === "entrar" ? "Código para entrar" : "Código para activar la verificación en dos pasos",
    parrafos: [
      `Tu código es ${codigo}. Vence en ${MINUTOS_CODIGO} minutos.`,
      proposito === "entrar"
        ? "Alguien escribió bien tu contraseña. Si no fuiste tú, no compartas este código y cambia tu contraseña."
        : "Si no estabas activando la verificación en dos pasos en Mi perfil, ignora este correo.",
    ],
  });
}

// Manda un código nuevo por correo (como mucho 5 por hora por cuenta)
export async function mandarCodigoCorreo(cuenta: { usuario_id: number; correo_electronico: string }, proposito: Proposito) {
  if (!correoConfigurado()) throw new ErrorHttp(503, "El envío de correos no está disponible ahora. Usa un código de respaldo.");
  await limite("envioCodigo", `u${cuenta.usuario_id}`).consumir();
  const codigo = await guardarCodigo(cuenta.usuario_id, proposito);
  await enviarCodigo(cuenta.correo_electronico, codigo, proposito);
}

// Revisa un código por correo; cada error suma un intento al código y al llegar a 5 deja de servir
async function usarCodigo(usuarioId: number, proposito: Proposito, codigo: string): Promise<{ secreto_pendiente: string | null } | null> {
  return enTransaccion(async (c) => {
    const {
      rows: [fila],
    } = await c.query<{ codigo_id: number; codigo_hash: string; secreto_pendiente: string | null; intentos: number }>(
      `SELECT codigo_id, codigo_hash, secreto_pendiente, intentos FROM codigos_dos_pasos
       WHERE usuario_id = $1 AND proposito = $2 AND vence > now() FOR UPDATE`,
      [usuarioId, proposito]
    );
    if (!fila || fila.intentos >= INTENTOS_POR_CODIGO) return null;
    if (fila.codigo_hash !== hashCodigo(usuarioId, codigo)) {
      await c.query("UPDATE codigos_dos_pasos SET intentos = intentos + 1 WHERE codigo_id = $1", [fila.codigo_id]);
      return null;
    }
    await c.query("DELETE FROM codigos_dos_pasos WHERE codigo_id = $1", [fila.codigo_id]);
    return { secreto_pendiente: fila.secreto_pendiente };
  });
}

// ---------- Segundo paso ----------

// ¿El código sirve para esta cuenta? Acepta el de su método (app o correo) o uno de respaldo.
// Devuelve "respaldo" si se usó un código de respaldo (para decir cuántos quedan).
export async function verificarSegundoPaso(cuenta: CuentaDosPasos, codigo: unknown): Promise<"metodo" | "respaldo" | null> {
  if (pareceRespaldo(codigo)) {
    const normal = normalizarRespaldo(codigo)!;
    const { rowCount } = await obtenerPool().query(
      `UPDATE codigos_recuperacion SET usado_en = now()
       WHERE usuario_id = $1 AND codigo_hash = $2 AND usado_en IS NULL`,
      [cuenta.usuario_id, hashToken(normal)]
    );
    return rowCount ? "respaldo" : null;
  }
  const limpio = limpiarCodigo(codigo);
  if (cuenta.dos_pasos_metodo === "app" && cuenta.dos_pasos_secreto) {
    const ultimo = cuenta.dos_pasos_ultimo_paso;
    const paso = verificarTotp(cuenta.dos_pasos_secreto, limpio, ultimo);
    if (paso === null) return null;
    // Atómico: si dos peticiones traen el mismo código a la vez, solo una gana
    const { rowCount } = await obtenerPool().query(
      `UPDATE usuarios SET dos_pasos_ultimo_paso = $2
       WHERE usuario_id = $1 AND (dos_pasos_ultimo_paso IS NULL OR dos_pasos_ultimo_paso < $2)`,
      [cuenta.usuario_id, paso]
    );
    return rowCount ? "metodo" : null;
  }
  if (cuenta.dos_pasos_metodo === "correo") {
    return (await usarCodigo(cuenta.usuario_id, "entrar", limpio)) ? "metodo" : null;
  }
  return null;
}

// Lo mismo, con el límite de intentos fallidos por cuenta (5 cada 15 minutos).
// status: 401 al entrar; 403 con la sesión abierta (Mi perfil), porque las páginas cierran la
// sesión al recibir un 401 (lib/cliente/api.ts).
export async function exigirSegundoPaso(cuenta: CuentaDosPasos, codigo: unknown, status: 401 | 403 = 401): Promise<"metodo" | "respaldo"> {
  if (!limpiarCodigo(codigo)) throw new ErrorHttp(400, "Escribe el código.", { campo: "codigo" });
  const intentos = limite("codigoDosPasos", `u${cuenta.usuario_id}`);
  await intentos.comprobar();
  const resultado = await verificarSegundoPaso(cuenta, codigo);
  if (!resultado) {
    await intentos.sumarFallo();
    throw new ErrorHttp(status, "El código no es correcto o ya venció.", { campo: "codigo" });
  }
  return resultado;
}

export async function cuentaDosPasos(usuarioId: number): Promise<CuentaDosPasos & CuentaSesion & { eliminada_en: Date | null; estado_cuenta: string | null }> {
  const {
    rows: [cuenta],
  } = await obtenerPool().query(
    `SELECT usuario_id, correo_electronico, tipo_rol, version_sesion, estado_cuenta, eliminada_en,
            dos_pasos_metodo, dos_pasos_secreto, dos_pasos_ultimo_paso
     FROM usuarios WHERE usuario_id = $1`,
    [usuarioId]
  );
  if (!cuenta) throw new ErrorHttp(404, "No encontramos tu cuenta.");
  return cuenta;
}

export async function codigosRestantes(usuarioId: number): Promise<number> {
  const {
    rows: [{ n }],
  } = await obtenerPool().query<{ n: number }>(
    "SELECT count(*)::int AS n FROM codigos_recuperacion WHERE usuario_id = $1 AND usado_en IS NULL",
    [usuarioId]
  );
  return n;
}

// ---------- Mi perfil ----------

export async function estadoDosPasos(usuarioId: number) {
  const cuenta = await cuentaDosPasos(usuarioId);
  return {
    metodo: cuenta.dos_pasos_metodo,
    codigosRestantes: cuenta.dos_pasos_metodo ? await codigosRestantes(usuarioId) : 0,
    correoDisponible: correoConfigurado(),
    obligatoria: esObligatoria(cuenta),
  };
}

// Paso 1 de activar: con app devuelve el QR y la clave; con correo manda un código
export async function iniciarActivacion(usuarioId: number, metodo: unknown) {
  if (!esMetodo(metodo)) throw new ErrorHttp(400, "Elige cómo quieres recibir el código: app o correo.");
  const cuenta = await cuentaDosPasos(usuarioId);
  if (cuenta.dos_pasos_metodo) throw new ErrorHttp(409, "La verificación en dos pasos ya está activa. Desactívala primero para cambiar el método.");
  if (metodo === "correo") {
    if (!correoConfigurado()) throw new ErrorHttp(503, "El envío de correos no está disponible ahora. Elige la app.");
    await limite("envioCodigo", `u${usuarioId}`).consumir();
    const codigo = await guardarCodigo(usuarioId, "activar");
    await enviarCodigo(cuenta.correo_electronico, codigo, "activar");
    return { metodo, message: `Te enviamos un código a ${cuenta.correo_electronico}.` };
  }
  const secreto = nuevoSecreto();
  // El secreto queda pendiente hasta que la persona escriba un código de la app
  await guardarCodigo(usuarioId, "activar", secreto);
  const enlace = enlaceOtpauth(secreto, cuenta.correo_electronico);
  const qr = await QRCode.toDataURL(enlace, { margin: 1, width: 220, errorCorrectionLevel: "M" });
  return { metodo, secreto, enlace, qr };
}

async function guardarCodigosRespaldo(c: PoolClient, usuarioId: number) {
  const codigos = nuevosCodigosRespaldo();
  await c.query("DELETE FROM codigos_recuperacion WHERE usuario_id = $1", [usuarioId]);
  await c.query(
    "INSERT INTO codigos_recuperacion (usuario_id, codigo_hash) SELECT $1, unnest($2::text[])",
    [usuarioId, codigos.map((codigo) => hashToken(codigo))]
  );
  return codigos;
}

// Paso 2 de activar: con el código correcto la activa, cierra las demás sesiones y entrega los
// códigos de respaldo (se muestran una sola vez)
export async function confirmarActivacion(usuarioId: number, codigo: unknown): Promise<{ cuenta: CuentaSesion; codigos: string[] }> {
  const limpio = limpiarCodigo(codigo);
  if (!limpio) throw new ErrorHttp(400, "Escribe el código.", { campo: "codigo" });
  const intentos = limite("codigoDosPasos", `u${usuarioId}`);
  await intentos.comprobar();
  const {
    rows: [pendiente],
  } = await obtenerPool().query<{ secreto_pendiente: string | null; codigo_hash: string; intentos: number }>(
    "SELECT secreto_pendiente, codigo_hash, intentos FROM codigos_dos_pasos WHERE usuario_id = $1 AND proposito = 'activar' AND vence > now()",
    [usuarioId]
  );
  if (!pendiente) throw new ErrorHttp(410, "Pasaron más de 10 minutos. Empieza de nuevo.");

  let metodo: Metodo;
  let paso: number | null = null;
  if (pendiente.secreto_pendiente) {
    metodo = "app";
    paso = verificarTotp(pendiente.secreto_pendiente, limpio);
    if (paso === null) {
      await intentos.sumarFallo();
      throw new ErrorHttp(403, "El código no coincide. Revisa que la hora de tu teléfono esté bien y escribe el código que se ve ahora.", { campo: "codigo" });
    }
  } else {
    metodo = "correo";
    if (!(await usarCodigo(usuarioId, "activar", limpio))) {
      await intentos.sumarFallo();
      throw new ErrorHttp(403, "El código no es correcto o ya venció.", { campo: "codigo" });
    }
  }

  return enTransaccion(async (c) => {
    const {
      rows: [cuenta],
    } = await c.query<CuentaSesion>(
      `UPDATE usuarios SET dos_pasos_metodo = $2, dos_pasos_secreto = $3, dos_pasos_ultimo_paso = $4,
              version_sesion = version_sesion + 1
       WHERE usuario_id = $1 AND dos_pasos_metodo IS NULL
       RETURNING usuario_id, tipo_rol, version_sesion, correo_electronico`,
      [usuarioId, metodo, pendiente.secreto_pendiente, paso]
    );
    if (!cuenta) throw new ErrorHttp(409, "La verificación en dos pasos ya está activa.");
    await c.query("DELETE FROM codigos_dos_pasos WHERE usuario_id = $1", [usuarioId]);
    const codigos = await guardarCodigosRespaldo(c, usuarioId);
    return { cuenta, codigos };
  });
}

// Desactivar: contraseña y un código (de su método o de respaldo)
export async function desactivar(usuarioId: number, contrasena: unknown, codigo: unknown): Promise<CuentaSesion> {
  const cuenta = await cuentaDosPasos(usuarioId);
  if (!cuenta.dos_pasos_metodo) throw new ErrorHttp(409, "La verificación en dos pasos no está activa.");
  if (esObligatoria(cuenta)) throw new ErrorHttp(403, "Las cuentas de administrador deben tener la verificación en dos pasos. Puedes crear códigos de respaldo nuevos, pero no desactivarla.");
  await comprobarContrasena(usuarioId, contrasena);
  await exigirSegundoPaso(cuenta, codigo, 403);
  return quitar(usuarioId);
}

// La quita sin pedir nada (la usa también el administrador) y cierra todas las sesiones
// Con autor, la quita un administrador (soporte) y queda en la bitácora
export async function quitar(usuarioId: number, autor?: Autor): Promise<CuentaSesion> {
  return enTransaccion(async (c) => {
    const {
      rows: [cuenta],
    } = await c.query<CuentaSesion>(
      `UPDATE usuarios SET dos_pasos_metodo = NULL, dos_pasos_secreto = NULL, dos_pasos_ultimo_paso = NULL,
              version_sesion = version_sesion + 1
       WHERE usuario_id = $1 RETURNING usuario_id, tipo_rol, version_sesion, correo_electronico`,
      [usuarioId]
    );
    if (!cuenta) throw new ErrorHttp(404, "Usuario no encontrado.");
    await c.query("DELETE FROM codigos_dos_pasos WHERE usuario_id = $1", [usuarioId]);
    await c.query("DELETE FROM codigos_recuperacion WHERE usuario_id = $1", [usuarioId]);
    if (autor) await registrar(c, autor, { accion: "usuario_quitar_dos_pasos", objetivo: "Usuario", objetivoId: usuarioId, usuarioId });
    return cuenta;
  });
}

// Códigos de respaldo nuevos (los anteriores dejan de servir); pide la contraseña
export async function regenerarRespaldo(usuarioId: number, contrasena: unknown): Promise<string[]> {
  const cuenta = await cuentaDosPasos(usuarioId);
  if (!cuenta.dos_pasos_metodo) throw new ErrorHttp(409, "La verificación en dos pasos no está activa.");
  await comprobarContrasena(usuarioId, contrasena);
  return enTransaccion((c) => guardarCodigosRespaldo(c, usuarioId));
}
