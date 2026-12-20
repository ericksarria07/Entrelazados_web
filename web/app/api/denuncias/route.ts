// POST /api/denuncias { tipo, ofertaId | usuarioId, motivo, detalle }: avisar a quienes administran.
// tipo: 'Publicacion' (ofertaId), 'Persona' o 'Conversacion' (usuarioId: la otra persona).
import { urlPublica } from "@/lib/config";
import { crearDenuncia } from "@/lib/denuncias";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  await crearDenuncia(usuario.id, await leerCuerpo(req), urlPublica(req));
  return json({ success: true, message: "Recibimos tu denuncia. Te avisaremos cuando la revisemos." }, 201);
});
