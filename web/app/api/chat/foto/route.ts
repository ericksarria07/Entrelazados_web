// POST /api/chat/foto (multipart: foto, destinatarioId, texto opcional): mandar una foto por el
// chat. Las mismas reglas que un mensaje (lib/chat-envio.ts) y 30 fotos por hora (LIMITE_FOTOS_CHAT).
// La foto es privada (lib/fotos-chat.ts). Sin el Blob store privado en Vercel responde 503.
import { enviarMensaje } from "@/lib/chat-envio";
import { fotosChatDisponibles } from "@/lib/fotos-chat";
import { leerArchivos, revisarArchivos, validarFotos } from "@/lib/fotos";
import { ErrorHttp, json, leerFormulario, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const remitenteId = (await exigirSesion(req)).id;
  if (!fotosChatDisponibles()) throw new ErrorHttp(503, "Las fotos en el chat todavía no están disponibles.");
  const { campos, archivos } = await leerFormulario(req, "foto");
  if (archivos.length !== 1) throw new ErrorHttp(400, "Elige una foto.");
  const errorArchivos = revisarArchivos(archivos);
  if (errorArchivos) throw new ErrorHttp(400, errorArchivos);
  const [foto] = await leerArchivos(archivos);
  const errorFoto = validarFotos([foto]);
  if (errorFoto) throw new ErrorHttp(400, errorFoto);
  await enviarMensaje({ remitenteId, destinatarioId: campos.destinatarioId, texto: campos.texto, foto });
  return json({ success: true, message: "Foto enviada." });
});
