// POST /api/tratos/[id]/falta-algo { motivo }: la otra parte marcó el trato como completado y quien
// responde dice que todavía falta algo (5 a 300 caracteres). Se borra la petición, el motivo queda en
// el chat y el trato sigue abierto (lib/tratos.ts, faltaAlgo).
import { urlPublica } from "@/lib/config";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";
import { faltaAlgo } from "@/lib/tratos";

export const POST = ruta<RouteContext<"/api/tratos/[id]/falta-algo">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const b = await leerCuerpo(req);
  const r = await faltaAlgo({ tratoId: Number((await ctx.params).id), usuarioId: usuario.id, motivo: b.motivo }, urlPublica(req));
  return json({ message: "Le avisamos a la otra parte que todavía falta algo. El trato sigue abierto.", ...r });
});
