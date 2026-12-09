// GET /api/chat/foto/[mensajeId]: la foto de un mensaje del chat. Solo para las dos personas de la
// conversación (y la administración, para revisar denuncias). Nunca se guarda en la caché de Vercel.
import { obtenerPool } from "@/lib/db";
import { leerFotoChat } from "@/lib/fotos-chat";
import { ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

const noEncontrada = () => new Response("No encontrada", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export const GET = ruta<RouteContext<"/api/chat/foto/[id]">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const id = enteroPositivo((await ctx.params).id);
  if (!id) return noEncontrada();
  const {
    rows: [m],
  } = await obtenerPool().query<{ foto_url: string | null; remitente_id: number; destinatario_id: number }>(
    "SELECT foto_url, remitente_id, destinatario_id FROM mensajes_chat WHERE mensaje_id = $1",
    [id]
  );
  // Ajena: 404, igual que si no existiera (no se dice que hay una foto)
  if (!m?.foto_url || (!usuario.esAdmin && m.remitente_id !== usuario.id && m.destinatario_id !== usuario.id)) return noEncontrada();
  const foto = await leerFotoChat(m.foto_url);
  if (!foto) return noEncontrada();
  return new Response(foto.cuerpo, {
    headers: {
      "Content-Type": foto.tipo,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
});
