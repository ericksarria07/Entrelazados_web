// GET /api/seguimientos: los proveedores que sigo (lib/seguimientos.ts)
import { json, ruta } from "@/lib/http";
import { listarSeguidos } from "@/lib/seguimientos";
import { exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  return json(await listarSeguidos(usuario.id));
});
