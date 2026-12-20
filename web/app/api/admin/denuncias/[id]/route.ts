// PUT /api/admin/denuncias/[id] { estado: 'Resuelta' | 'Descartada', nota }: cerrar una denuncia.
// A quien denunció le llega un aviso sin la decisión ni la nota.
import { autorDe } from "@/lib/bitacora";
import { revisarDenuncia } from "@/lib/denuncias";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";

export const PUT = ruta<RouteContext<"/api/admin/denuncias/[id]">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  await revisarDenuncia(autorDe(req, admin), (await ctx.params).id, await leerCuerpo(req));
  return json({ success: true, message: "Denuncia cerrada." });
});
