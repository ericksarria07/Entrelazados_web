// POST /api/grupos/[id]/participacion { cantidad }: sumarme (estando dentro del radio).
// PATCH { cantidad }: cambiar mi cantidad. Si con eso se llega a la meta, la compra se logra y se
// crea una solicitud por participante. DELETE: salir (quien la abrió la cancela en su lugar).
import { urlPublica } from "@/lib/config";
import { participar, salir } from "@/lib/grupos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

type Contexto = RouteContext<"/api/grupos/[id]/participacion">;

async function sumarOCambiar(req: Request, ctx: Contexto) {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  await limite("compras", `u${usuario.id}`).consumir();
  return json(await participar(usuario.id, (await ctx.params).id, (await leerCuerpo(req)).cantidad, urlPublica(req)));
}

export const POST = ruta<Contexto>(sumarOCambiar);
export const PATCH = ruta<Contexto>(sumarOCambiar);

export const DELETE = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await salir(usuario.id, (await ctx.params).id));
});
