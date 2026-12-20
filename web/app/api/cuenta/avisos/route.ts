// PUT /api/cuenta/avisos { chatPorCorreo?: boolean, reposicionPorCorreo?: boolean }: encender o apagar
// el correo por mensajes del chat sin leer (lib/avisos-chat.ts) y el de reponer material
// (lib/reposicion.ts, solo emprendedores). Se cambia desde Mi perfil.
import { cambiarAvisosChat } from "@/lib/avisos-chat";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { cambiarAvisosReposicion } from "@/lib/reposicion";
import { exigirSesion } from "@/lib/sesion";

export const PUT = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { chatPorCorreo, reposicionPorCorreo } = await leerCuerpo(req);
  const hayChat = typeof chatPorCorreo === "boolean";
  const hayReposicion = typeof reposicionPorCorreo === "boolean";
  if (!hayChat && !hayReposicion) throw new ErrorHttp(400, "Falta decir si querés el aviso (true o false).");
  if (hayChat) await cambiarAvisosChat(usuario.id, chatPorCorreo);
  if (hayReposicion) await cambiarAvisosReposicion(usuario.id, reposicionPorCorreo);
  const mensajes: string[] = [];
  if (hayChat)
    mensajes.push(chatPorCorreo ? "Te avisaremos por correo si tenés mensajes sin leer." : "Ya no te avisaremos por correo de los mensajes sin leer.");
  if (hayReposicion)
    mensajes.push(
      reposicionPorCorreo ? "Te avisaremos por correo cuando te toque reponer material." : "Ya no te avisaremos por correo de reponer material (en la campana sí)."
    );
  return json({
    success: true,
    ...(hayChat ? { chatPorCorreo } : {}),
    ...(hayReposicion ? { reposicionPorCorreo } : {}),
    message: mensajes.join(" "),
  });
});
