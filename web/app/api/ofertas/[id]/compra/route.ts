// POST /api/ofertas/[id]/compra { cantidad, precioVisto?, precioUnitarioVisto?, precioPropuesto? }: solicitar la compra (emprendedor)
import { solicitarCompra } from "@/lib/compras";
import { urlPublica } from "@/lib/config";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

export const POST = ruta<RouteContext<"/api/ofertas/[id]/compra">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  await limite("compras", `u${usuario.id}`).consumir();
  const b = await leerCuerpo(req);
  const r = await solicitarCompra(
    { ofertaId: (await ctx.params).id, compradorId: usuario.id, cantidad: b.cantidad, precioVisto: b.precioVisto, precioUnitarioVisto: b.precioUnitarioVisto, precioPropuesto: b.precioPropuesto },
    urlPublica(req)
  );
  return json({ message: "Solicitud enviada. Te avisaremos cuando el proveedor responda.", ...r }, 201);
});
