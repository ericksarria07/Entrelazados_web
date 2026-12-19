// PUT /api/inventario/[material] (emprendedores): { cantidad?, minimo? } corrige a mano lo que tengo
// de un material (queda un movimiento «Ajuste») y/o desde cuánto avisarme (minimo null lo quita)
import { ajustar, inventarioDe } from "@/lib/inventario";
import { esMaterial, leerCantidad } from "@/lib/inventario-reglas";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

type Contexto = RouteContext<"/api/inventario/[material]">;

export const PUT = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  const { material } = await ctx.params;
  if (!esMaterial(material)) throw new ErrorHttp(404, "Ese material no está en la lista.");
  const body = await leerCuerpo(req);
  const cantidad = leerCantidad(body.cantidad);
  if ("error" in cantidad) throw new ErrorHttp(400, `Cantidad: ${cantidad.error}`);
  const minimo = leerCantidad(body.minimo, { permiteVacio: true });
  if ("error" in minimo) throw new ErrorHttp(400, `Mínimo: ${minimo.error}`);
  await ajustar(usuario.id, material, { cantidad: cantidad.valor ?? undefined, minimo: minimo.valor });
  return json(await inventarioDe(usuario.id));
});
