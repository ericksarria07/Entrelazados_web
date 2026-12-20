// ==========================================================================
// VERIFICACIÓN EN DOS PASOS: reglas puras (sin base de datos ni "@/", se prueban con node --test)
//
// TOTP (RFC 6238), el código de 6 dígitos de Google Authenticator, Authy, 1Password...:
//   HMAC-SHA1(secreto, número de paso de 30 s) → 6 dígitos. Se acepta el paso actual y uno
//   antes o después (relojes un poco desfasados). Un mismo paso no sirve dos veces: se guarda el
//   último usado (usuarios.dos_pasos_ultimo_paso).
// Códigos de respaldo: 8 de un solo uso, "xxxx-xxxx" con letras y números que no se confunden.
// ==========================================================================
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

export const PASO_SEGUNDOS = 30;
export const DIGITOS = 6;
export const VENTANA = 1; // pasos aceptados antes y después del actual
export const CANTIDAD_RESPALDO = 8;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function aBase32(datos: Buffer): string {
  let bits = 0;
  let valor = 0;
  let salida = "";
  for (const byte of datos) {
    valor = (valor << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      salida += BASE32[(valor >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) salida += BASE32[(valor << (5 - bits)) & 31];
  return salida;
}

export function deBase32(texto: string): Buffer {
  const limpio = texto.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let valor = 0;
  const bytes: number[] = [];
  for (const letra of limpio) {
    const i = BASE32.indexOf(letra);
    if (i < 0) throw new Error("Secreto base32 inválido");
    valor = (valor << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// 20 bytes al azar (160 bits, lo que recomienda el RFC para SHA-1), en base32
export const nuevoSecreto = () => aBase32(randomBytes(20));

export const pasoActual = (ahoraMs = Date.now()) => Math.floor(ahoraMs / 1000 / PASO_SEGUNDOS);

export function codigoTotp(secreto: string, paso: number): string {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const hmac = createHmac("sha1", deBase32(secreto)).update(contador).digest();
  const desfase = hmac[hmac.length - 1] & 0x0f;
  const numero = (hmac.readUInt32BE(desfase) & 0x7fffffff) % 10 ** DIGITOS;
  return String(numero).padStart(DIGITOS, "0");
}

const iguales = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Solo dígitos: se aceptan espacios o guiones que la persona copie de la app ("123 456")
export const limpiarCodigo = (codigo: unknown) => String(codigo ?? "").replace(/[\s-]/g, "");

// Devuelve el paso que coincidió (para guardarlo y no aceptarlo otra vez) o null.
// ultimoUsado: el último paso aceptado de esa cuenta; ese y los anteriores ya no sirven.
export function verificarTotp(secreto: string, codigo: unknown, ultimoUsado: number | null = null, ahoraMs = Date.now()): number | null {
  const limpio = limpiarCodigo(codigo);
  if (!/^\d{6}$/.test(limpio)) return null;
  const actual = pasoActual(ahoraMs);
  for (let d = -VENTANA; d <= VENTANA; d++) {
    const paso = actual + d;
    if (ultimoUsado !== null && paso <= ultimoUsado) continue;
    if (iguales(codigoTotp(secreto, paso), limpio)) return paso;
  }
  return null;
}

// Dirección otpauth:// que lee la app desde el QR
export function enlaceOtpauth(secreto: string, cuenta: string, emisor = "EntreLazados"): string {
  const etiqueta = encodeURIComponent(`${emisor}:${cuenta}`);
  const params = new URLSearchParams({ secret: secreto, issuer: emisor, algorithm: "SHA1", digits: String(DIGITOS), period: String(PASO_SEGUNDOS) });
  return `otpauth://totp/${etiqueta}?${params}`;
}

// Código por correo: 6 dígitos al azar
export const codigoCorreo = () => String(randomInt(0, 10 ** DIGITOS)).padStart(DIGITOS, "0");

// Códigos de respaldo: sin 0/O, 1/I/L para que no se confundan al copiarlos
const LETRAS_RESPALDO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function nuevosCodigosRespaldo(cantidad = CANTIDAD_RESPALDO): string[] {
  const uno = () => Array.from({ length: 8 }, () => LETRAS_RESPALDO[randomInt(0, LETRAS_RESPALDO.length)]).join("");
  return Array.from({ length: cantidad }, () => {
    const c = uno();
    return `${c.slice(0, 4)}-${c.slice(4)}`;
  });
}

// "abcd efgh", "ABCD-EFGH" y "abcdefgh" son el mismo código
export function normalizarRespaldo(codigo: unknown): string | null {
  const limpio = String(codigo ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (!/^[A-Z0-9]{8}$/.test(limpio)) return null;
  return `${limpio.slice(0, 4)}-${limpio.slice(4)}`;
}

// ¿Parece un código de respaldo (letras) o uno de 6 dígitos?
export const pareceRespaldo = (codigo: unknown) => normalizarRespaldo(codigo) !== null && !/^\d+$/.test(limpiarCodigo(codigo));
