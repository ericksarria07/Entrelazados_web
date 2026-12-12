// ==========================================================================
// FOTOS EN EL CHAT
// A diferencia de las fotos de publicaciones y de perfil, estas son PRIVADAS: solo las ven las
// dos personas de la conversación (y la administración si se denuncia). Se guardan con
// lib/archivos-privados.ts en la carpeta "chat/" (Blob privado en Vercel, disco en tu máquina).
// Sin BLOB_PRIVADO_READ_WRITE_TOKEN, en Vercel el botón no aparece y la API responde 503.
// El navegador las pide a /api/chat/foto/[mensajeId], que revisa la sesión antes de entregarlas.
// ==========================================================================
import { archivosPrivadosDisponibles, borrarPrivados, guardarPrivado, leerPrivado } from "@/lib/archivos-privados";
import type { Foto } from "@/lib/fotos";

export const fotosChatDisponibles = archivosPrivadosDisponibles;
export const guardarFotoChat = (foto: Foto) => guardarPrivado("chat", foto);
export const leerFotoChat = (pathname: string) => leerPrivado("chat", pathname);
export const borrarFotosChat = (pathnames: (string | null)[]) => borrarPrivados("chat", pathnames);
