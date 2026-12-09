// ==========================================================================
// ENVIAR UN MENSAJE DEL CHAT (con texto, con foto o con las dos cosas)
// Lo usan POST /api/chat/enviar (texto) y POST /api/chat/foto (foto y texto opcional).
// El remitente es siempre el de la sesión. Mismas reglas para los dos: no a uno mismo, no a una
// cuenta eliminada, no con bloqueo, y el límite de 20 por minuto (LIMITE_CHAT).
// ==========================================================================
import { exigirSinBloqueo } from "@/lib/bloqueos";
import { obtenerPool } from "@/lib/db";
import { borrarFotosChat, guardarFotoChat } from "@/lib/fotos-chat";
import type { Foto } from "@/lib/fotos";
import { ErrorHttp } from "@/lib/http";
import { limite } from "@/lib/limites";
import { aUsuario } from "@/lib/tiempo-real";
import { enteroPositivo } from "@/lib/utilidades";

export const LARGO_MAXIMO = 2000;

export async function enviarMensaje({ remitenteId, destinatarioId, texto, foto }: { remitenteId: number; destinatarioId: unknown; texto: unknown; foto?: Foto }) {
  const contenido = typeof texto === "string" ? texto : "";
  if (!destinatarioId || (!foto && !contenido.trim())) throw new ErrorHttp(400, "Contenido del mensaje incompleto.");
  if (contenido.length > LARGO_MAXIMO) throw new ErrorHttp(400, `El mensaje es demasiado largo (máximo ${LARGO_MAXIMO} caracteres).`);
  const destino = enteroPositivo(destinatarioId);
  if (destino === remitenteId) throw new ErrorHttp(400, "No puedes enviarte mensajes a ti mismo.");
  if (!destino) throw new ErrorHttp(404, "Esa persona no existe.");
  await limite("chat", `u${remitenteId}`).consumir();
  if (foto) await limite("fotosChat", `u${remitenteId}`).consumir();
  const pool = obtenerPool();
  const { rows: eliminada } = await pool.query("SELECT 1 FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NOT NULL", [destino]);
  if (eliminada.length) throw new ErrorHttp(409, "Esta persona eliminó su cuenta: ya no puede recibir mensajes.");
  await exigirSinBloqueo(pool, remitenteId, destino);
  // La foto se guarda primero; si la base falla, se borra
  const pathname = foto ? await guardarFotoChat(foto) : null;
  try {
    await pool.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto, foto_url) VALUES ($1, $2, $3, $4)", [
      remitenteId,
      destino,
      contenido.trim() ? contenido : "",
      pathname,
    ]);
  } catch (err) {
    await borrarFotosChat([pathname]);
    // 23503: el destinatario no existe (llave foránea)
    if ((err as { code?: string }).code === "23503") throw new ErrorHttp(404, "Esa persona no existe.");
    throw err;
  }
  for (const id of [destino, remitenteId]) aUsuario(id, "chat:mensaje", { remitenteId, destinatarioId: destino });
}
