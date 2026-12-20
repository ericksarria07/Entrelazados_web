// /api/bloqueos/[id], con el id de la otra persona. GET: si la bloqueé y cuántos tratos abiertos
// tenemos · PUT: bloquearla · DELETE: desbloquearla. La otra persona no recibe ningún aviso.
import { bloquear, desbloquear, situacionBloqueo } from "@/lib/bloqueos";
import { json, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

type Contexto = RouteContext<"/api/bloqueos/[id]">;

export const GET = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  return json(await situacionBloqueo(usuario.id, (await ctx.params).id));
});

export const PUT = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  await bloquear(usuario.id, (await ctx.params).id);
  return json({ success: true, message: "Bloqueaste a esta persona." });
});

export const DELETE = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  await desbloquear(usuario.id, (await ctx.params).id);
  return json({ success: true, message: "Desbloqueaste a esta persona." });
});
