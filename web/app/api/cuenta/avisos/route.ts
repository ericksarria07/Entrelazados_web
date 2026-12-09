// PUT /api/cuenta/avisos { chatPorCorreo: boolean }: encender o apagar el correo por mensajes
// del chat sin leer (lib/avisos-chat.ts). Se cambia desde Mi perfil.
import { cambiarAvisosChat } from "@/lib/avisos-chat";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const PUT = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { chatPorCorreo } = await leerCuerpo(req);
  if (typeof chatPorCorreo !== "boolean") throw new ErrorHttp(400, "Falta decir si quieres el aviso (true o false).");
  await cambiarAvisosChat(usuario.id, chatPorCorreo);
  return json({
    success: true,
    chatPorCorreo,
    message: chatPorCorreo ? "Te avisaremos por correo si tienes mensajes sin leer." : "Ya no te avisaremos por correo de los mensajes sin leer.",
  });
});
