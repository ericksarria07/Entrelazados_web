// GET /api/admin/denuncias?pagina=: las denuncias, con las pendientes primero
import { listarDenuncias } from "@/lib/denuncias";
import { json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { leerPaginacion } from "@/lib/utilidades";

const POR_PAGINA = 10;

export const GET = ruta(async (req) => {
  const admin = await exigirAdmin(req);
  const p = leerPaginacion(new URL(req.url).searchParams, POR_PAGINA) ?? { pagina: 1, porPagina: POR_PAGINA, offset: 0 };
  return json(await listarDenuncias(admin.id, p));
});
