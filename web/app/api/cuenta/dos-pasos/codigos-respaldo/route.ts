// POST /api/cuenta/dos-pasos/codigos-respaldo { contrasena }: 8 códigos de respaldo nuevos. Los
// anteriores dejan de servir. Es la única vez que se ven.
import { regenerarRespaldo } from "@/lib/dos-pasos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { contrasena } = await leerCuerpo(req);
  const codigos = await regenerarRespaldo(usuario.id, contrasena);
  return json({ success: true, codigos, message: "Tus códigos de respaldo anteriores ya no sirven." });
});
