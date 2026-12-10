// ==========================================================================
// FOTOS EN EL CHAT
// A diferencia de las fotos de publicaciones y de perfil, estas son PRIVADAS: solo las ven las
// dos personas de la conversación (y la administración si se denuncia).
//   * En Vercel van a un Blob store PRIVADO aparte. Su token se lee de BLOB_PRIVADO_READ_WRITE_TOKEN
//     (al conectar el store al proyecto se elige el prefijo BLOB_PRIVADO). Sin esa variable, en
//     Vercel las fotos del chat están apagadas: el botón no aparece y la API responde 503.
//   * En tu máquina y en las pruebas van a disco (UPLOADS_DIR/chat), nunca a una ruta pública.
// En la base queda solo el pathname ("chat/<uuid>.webp"); el navegador las pide a
// /api/chat/foto/[mensajeId], que revisa la sesión antes de entregarlas.
// ==========================================================================
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { del, get, put } from "@vercel/blob";
import { CONTENT_TYPE, type Foto, type Formato, carpetaLocal, detectarFormato } from "@/lib/fotos";

const token = () => (process.env.BLOB_PRIVADO_READ_WRITE_TOKEN ?? "").trim();

// Encendidas con el store privado, o fuera de Vercel (disco)
export const fotosChatDisponibles = () => Boolean(token()) || !process.env.VERCEL;

const PATHNAME = /^chat\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export async function guardarFotoChat(foto: Foto): Promise<string> {
  const formato = detectarFormato(foto.buffer)!;
  const pathname = `chat/${crypto.randomUUID()}.${formato}`;
  if (token()) {
    await put(pathname, foto.buffer, { access: "private", token: token(), contentType: CONTENT_TYPE[formato], addRandomSuffix: false });
  } else {
    await fs.promises.mkdir(/*turbopackIgnore: true*/ carpetaLocal("chat"), { recursive: true });
    await fs.promises.writeFile(/*turbopackIgnore: true*/ path.join(carpetaLocal("chat"), path.basename(pathname)), foto.buffer, { flag: "wx" });
  }
  return pathname;
}

// La foto para entregarla; null si no existe
export async function leerFotoChat(pathname: string): Promise<{ cuerpo: ReadableStream | Uint8Array<ArrayBuffer>; tipo: string } | null> {
  const coincide = PATHNAME.exec(pathname);
  if (!coincide) return null;
  const tipo = CONTENT_TYPE[coincide[1] as Formato];
  if (token()) {
    const r = await get(pathname, { access: "private", token: token() }).catch(() => null);
    return r && r.statusCode === 200 && r.stream ? { cuerpo: r.stream, tipo } : null;
  }
  try {
    return { cuerpo: new Uint8Array(await fs.promises.readFile(/*turbopackIgnore: true*/ path.join(carpetaLocal("chat"), path.basename(pathname)))), tipo };
  } catch {
    return null;
  }
}

// Nunca lanza: una foto que no se pudo borrar solo queda en el log
export async function borrarFotosChat(pathnames: (string | null)[]): Promise<void> {
  const validos = pathnames.filter((p): p is string => typeof p === "string" && PATHNAME.test(p));
  if (!validos.length) return;
  if (token()) {
    await del(validos, { token: token() }).catch((err) => console.error("⚠️ No se pudieron borrar fotos del chat:", (err as Error).message));
    return;
  }
  for (const p of validos) {
    await fs.promises.unlink(/*turbopackIgnore: true*/ path.join(carpetaLocal("chat"), path.basename(p))).catch(() => {});
  }
}
