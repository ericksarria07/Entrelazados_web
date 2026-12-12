// GET /api/admin/verificaciones?estado=pendientes|revisadas&pagina=: las verificaciones con
// documentos de los proveedores (lib/verificacion.ts)
import { json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { leerPaginacion } from "@/lib/utilidades";
import { listarVerificaciones } from "@/lib/verificacion";

const POR_PAGINA = 10;

export const GET = ruta(async (req) => {
  await exigirAdmin(req);
  const query = new URL(req.url).searchParams;
  const p = leerPaginacion(query, POR_PAGINA) ?? { pagina: 1, porPagina: POR_PAGINA, offset: 0 };
  return json(await listarVerificaciones(query.get("estado"), p));
});
