// PUT /api/admin/errores/[id]/resuelto: marcar un error del servidor como resuelto.
// Si vuelve a pasar, se reabre solo y se avisa otra vez (lib/errores.ts).
import { autorDe } from "@/lib/bitacora";
import { resolverError } from "@/lib/errores-admin";
import { json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";

export const PUT = ruta<RouteContext<"/api/admin/errores/[id]/resuelto">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  await resolverError((await ctx.params).id, autorDe(req, admin));
  return json({ success: true, message: "Error marcado como resuelto." });
});
