// GET /api/admin/errores?estado=abiertos|resueltos&pagina=: los errores del servidor (lib/errores.ts)
import { listarErrores } from "@/lib/errores-admin";
import { json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { leerPaginacion } from "@/lib/utilidades";

const POR_PAGINA = 10;

export const GET = ruta(async (req) => {
  await exigirAdmin(req);
  const query = new URL(req.url).searchParams;
  const p = leerPaginacion(query, POR_PAGINA) ?? { pagina: 1, porPagina: POR_PAGINA, offset: 0 };
  return json(await listarErrores(query.get("estado"), p));
});
