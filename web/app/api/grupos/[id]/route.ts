// GET /api/grupos/[id]: cómo va una compra en grupo (sin quiénes participan).
// DELETE: quien la abrió la cancela mientras siga abierta; se avisa a los demás.
import { urlPublica } from "@/lib/config";
import { cancelarGrupo, grupo } from "@/lib/grupos";
import { json, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

type Contexto = RouteContext<"/api/grupos/[id]">;

export const GET = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await grupo(usuario.id, (await ctx.params).id));
});

export const DELETE = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await cancelarGrupo(usuario.id, (await ctx.params).id, urlPublica(req)));
});
