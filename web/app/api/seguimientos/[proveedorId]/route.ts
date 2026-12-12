// POST /api/seguimientos/[proveedorId]: seguir a un proveedor (solo emprendedores) · DELETE: dejar de seguirlo
import { ErrorHttp, json, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { dejarDeSeguir, seguir } from "@/lib/seguimientos";
import { exigirSesion } from "@/lib/sesion";

type Contexto = RouteContext<"/api/seguimientos/[proveedorId]">;

export const POST = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  if (usuario.rol !== "emprendedor") throw new ErrorHttp(403, "Solo los emprendedores pueden seguir a un proveedor.");
  await limite("seguir", `u${usuario.id}`).consumir();
  const r = await seguir(usuario.id, (await ctx.params).proveedorId);
  return json(
    { message: r.nuevo ? "Ahora sigues a este proveedor: te avisaremos cuando publique algo." : "Ya seguías a este proveedor.", ...r },
    r.nuevo ? 201 : 200
  );
});

export const DELETE = ruta<Contexto>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  const r = await dejarDeSeguir(usuario.id, (await ctx.params).proveedorId);
  return json({ message: r.borrado ? "Dejaste de seguir a este proveedor." : "No seguías a este proveedor.", ...r });
});
