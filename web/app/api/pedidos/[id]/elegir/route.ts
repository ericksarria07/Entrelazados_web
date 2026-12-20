// POST /api/pedidos/[id]/elegir { cotizacionId, precioVisto? }: quien pidió elige una cotización y se crea el trato.
// Con precioVisto, si el proveedor cambió su precio desde que se mostró, responde 409 con el precio nuevo
import { urlPublica } from "@/lib/config";
import { elegirCotizacion } from "@/lib/cotizaciones";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta<RouteContext<"/api/pedidos/[id]/elegir">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const b = await leerCuerpo(req);
  const r = await elegirCotizacion(usuario.id, (await ctx.params).id, b.cotizacionId, urlPublica(req), b.precioVisto);
  return json({ message: `Elegiste la cotización de ${r.proveedor}. El trato quedó en proceso en tu dashboard; le avisamos por el chat.`, ...r }, 201);
});
