// POST /api/chat/enviar { destinatarioId, texto }. El remitente es siempre el usuario de la sesión.
// Máximo 20 por minuto (LIMITE_CHAT); los avisos automáticos de tratos y subastas no cuentan.
// El destinatario (y las otras pestañas del remitente) reciben "chat:mensaje" en tiempo real.
// Las fotos van por POST /api/chat/foto; las dos usan lib/chat-envio.ts.
import { enviarMensaje } from "@/lib/chat-envio";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const remitenteId = (await exigirSesion(req)).id;
  const { destinatarioId, texto } = await leerCuerpo(req);
  if (typeof texto !== "string" || !texto.trim()) throw new ErrorHttp(400, "Contenido del mensaje incompleto.");
  await enviarMensaje({ remitenteId, destinatarioId, texto });
  return json({ success: true, message: "Mensaje enviado y guardado." });
});
