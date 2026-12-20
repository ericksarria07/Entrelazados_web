// GET /api/pedidos: un emprendedor ve sus pedidos de cotización (con las cotizaciones recibidas);
//   un proveedor o un administrador, los pedidos abiertos (?categoria=ID&maxKm=N)
// POST /api/pedidos: pedir cotización (solo emprendedores). lib/cotizaciones.ts
import { urlPublica } from "@/lib/config";
import { crearPedido, misPedidos, pedidosAbiertos } from "@/lib/cotizaciones";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  if (usuario.rol === "emprendedor") return json(await misPedidos(usuario.id));
  const q = new URL(req.url).searchParams;
  return json(await pedidosAbiertos(usuario.id, { categoriaId: q.get("categoria"), maxKm: q.get("maxKm") }));
});

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  if (usuario.rol !== "emprendedor") throw new ErrorHttp(403, "Solo los emprendedores pueden pedir cotizaciones.");
  await limite("pedidos", `u${usuario.id}`).consumir();
  const r = await crearPedido(usuario.id, await leerCuerpo(req), urlPublica(req));
  return json({ message: "Listo: les avisamos a los proveedores de esa categoría. Te avisaremos cuando te coticen.", ...r }, 201);
});
