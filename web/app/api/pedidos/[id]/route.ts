// DELETE /api/pedidos/[id]: quien pidió cancela su pedido abierto; se avisa a quienes cotizaron
import { urlPublica } from "@/lib/config";
import { cancelarPedido } from "@/lib/cotizaciones";
import { json, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const DELETE = ruta<RouteContext<"/api/pedidos/[id]">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const r = await cancelarPedido(usuario.id, (await ctx.params).id, urlPublica(req));
  return json({ message: "Cancelaste el pedido." + (r.avisados ? " Les avisamos a quienes cotizaron." : ""), ...r });
});
