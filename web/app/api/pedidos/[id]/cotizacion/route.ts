// PUT /api/pedidos/[id]/cotizacion { precio, nota? }: un proveedor manda o cambia su cotización
import { urlPublica } from "@/lib/config";
import { cotizar } from "@/lib/cotizaciones";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirSesion } from "@/lib/sesion";

export const PUT = ruta<RouteContext<"/api/pedidos/[id]/cotizacion">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  if (usuario.rol !== "proveedor") throw new ErrorHttp(403, "Solo los proveedores pueden cotizar.");
  await limite("cotizaciones", `u${usuario.id}`).consumir();
  const r = await cotizar(usuario.id, (await ctx.params).id, await leerCuerpo(req), urlPublica(req));
  return json({ message: r.nueva ? "Enviamos tu cotización." : "Cambiamos tu cotización.", ...r }, r.nueva ? 201 : 200);
});
