// GET /api/cuenta/dos-pasos: si tengo la verificación en dos pasos, con qué método y cuántos
// códigos de respaldo me quedan; correoDisponible dice si se puede elegir el correo.
import { estadoDosPasos } from "@/lib/dos-pasos";
import { json, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  return json(await estadoDosPasos(usuario.id));
});
