// PUT /api/tratos/[id]/propuesta { accion: 'aceptar' | 'rechazar' | 'contraofertar', precio? }
// Responder la propuesta de precio de una compra directa pendiente (lib/negociacion.ts)
import { urlPublica } from "@/lib/config";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { responderPropuesta } from "@/lib/negociacion";
import { exigirSesion } from "@/lib/sesion";
import { cordobas } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/tratos/[id]/propuesta">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const b = await leerCuerpo(req);
  const r = await responderPropuesta(
    { tratoId: Number((await ctx.params).id), usuarioId: usuario.id, accion: b.accion, precio: b.precio },
    urlPublica(req)
  );
  const message =
    r.accion === "aceptar"
      ? `Aceptaste ${cordobas(r.precio)} c/u: el trato queda en proceso.`
      : r.accion === "contraofertar"
        ? `Propusiste ${cordobas(r.precio)} c/u. Te avisaremos cuando responda.`
        : "Rechazaste el precio propuesto: queda el de la publicación.";
  return json({ message: `${message} Le avisamos a la otra parte por el chat.`, ...r });
});
