// ==========================================================================
// ARCHIVOS PRIVADOS: fotos que no tienen dirección pública
//   * chat/          las fotos del chat (lib/fotos-chat.ts)
//   * verificacion/  la cédula o RUC y la selfie para la insignia «Verificado» (lib/verificacion.ts)
// En Vercel van a un Blob store PRIVADO aparte. Su token se lee de BLOB_PRIVADO_READ_WRITE_TOKEN
// (al conectar el store al proyecto se elige el prefijo BLOB_PRIVADO). Sin esa variable, en
// producción están apagadas. En las vistas previas, en tu máquina y en las pruebas van a disco
// (UPLOADS_DIR/<carpeta>), nunca a una ruta pública: el store solo se usa en producción, aunque
// la variable exista en otro entorno. En la base queda solo el pathname ("chat/<uuid>.webp"); el navegador las pide a una
// ruta de la API que revisa la sesión antes de entregarlas.
// ==========================================================================
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { CONTENT_TYPE, type Foto, type Formato, carpetaLocal, detectarFormato } from "@/lib/fotos";

export type CarpetaPrivada = "chat" | "verificacion";

const enProduccion = () => process.env.VERCEL_ENV === "production";
const token = () => (enProduccion() ? (process.env.BLOB_PRIVADO_READ_WRITE_TOKEN ?? "").trim() : "");

// Encendidos con el store privado, o fuera de producción (disco)
export const archivosPrivadosDisponibles = () => Boolean(token()) || !enProduccion();

const PATHNAME = /^(chat|verificacion)\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export const esPathnamePrivado = (pathname: unknown, carpeta: CarpetaPrivada): pathname is string =>
  typeof pathname === "string" && PATHNAME.exec(pathname)?.[1] === carpeta;

export async function guardarPrivado(carpeta: CarpetaPrivada, foto: Foto): Promise<string> {
  const formato = detectarFormato(foto.buffer)!;
  const pathname = `${carpeta}/${crypto.randomUUID()}.${formato}`;
  if (token()) {
    await put(pathname, foto.buffer, { access: "private", token: token(), contentType: CONTENT_TYPE[formato], addRandomSuffix: false });
  } else {
    await fs.promises.mkdir(/*turbopackIgnore: true*/ carpetaLocal(carpeta), { recursive: true });
    await fs.promises.writeFile(/*turbopackIgnore: true*/ path.join(carpetaLocal(carpeta), path.basename(pathname)), foto.buffer, { flag: "wx" });
  }
  return pathname;
}

// El archivo para entregarlo; null si no existe o no es de esa carpeta
export async function leerPrivado(
  carpeta: CarpetaPrivada,
  pathname: string
): Promise<{ cuerpo: ReadableStream | Uint8Array<ArrayBuffer>; tipo: string } | null> {
  const coincide = PATHNAME.exec(pathname);
  if (!coincide || coincide[1] !== carpeta) return null;
  const tipo = CONTENT_TYPE[coincide[2] as Formato];
  if (token()) {
    const r = await get(pathname, { access: "private", token: token() }).catch(() => null);
    return r && r.statusCode === 200 && r.stream ? { cuerpo: r.stream, tipo } : null;
  }
  try {
    return { cuerpo: new Uint8Array(await fs.promises.readFile(/*turbopackIgnore: true*/ path.join(carpetaLocal(carpeta), path.basename(pathname)))), tipo };
  } catch {
    return null;
  }
}

// Nunca lanza: un archivo que no se pudo borrar solo queda en el log
export async function borrarPrivados(carpeta: CarpetaPrivada, pathnames: (string | null | undefined)[]): Promise<void> {
  const validos = pathnames.filter((p) => esPathnamePrivado(p, carpeta));
  if (!validos.length) return;
  if (token()) {
    await del(validos, { token: token() }).catch((err) => console.error(`⚠️ No se pudieron borrar archivos privados (${carpeta}):`, (err as Error).message));
    return;
  }
  for (const p of validos) {
    await fs.promises.unlink(/*turbopackIgnore: true*/ path.join(carpetaLocal(carpeta), path.basename(p))).catch(() => {});
  }
}
