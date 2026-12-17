// GET /api/grupos/mios (emprendedores): las compras en grupo en las que estoy, abiertas y las
// cerradas de los últimos 60 días (dashboard)
import { misGrupos } from "@/lib/grupos";
import { json, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await misGrupos(usuario.id));
});
