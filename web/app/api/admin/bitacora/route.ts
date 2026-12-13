// GET /api/admin/bitacora?pagina=&porPagina=&admin=&accion=&usuario=&desde=AAAA-MM-DD&hasta=AAAA-MM-DD
// Lo que hicieron los administradores, el más reciente primero (lib/bitacora.ts). Solo administradores.
// porPagina llega hasta 5000 para la descarga en Excel. También devuelve las acciones y los
// administradores que aparecen, para los filtros del panel.
import { adminsDeLaBitacora, listarBitacora } from "@/lib/bitacora";
import { ACCIONES, MAXIMO_EXCEL, leerFiltros } from "@/lib/bitacora-reglas";
import { ErrorHttp, json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { leerPaginacion } from "@/lib/utilidades";

export const GET = ruta(async (req) => {
  await exigirAdmin(req);
  const query = new URL(req.url).searchParams;
  const filtros = leerFiltros(query);
  if ("error" in filtros) throw new ErrorHttp(400, filtros.error);
  if (!query.has("pagina")) query.set("pagina", "1");
  const pag = leerPaginacion(query, 20, MAXIMO_EXCEL)!;
  const [lista, admins] = await Promise.all([listarBitacora(filtros, pag), adminsDeLaBitacora()]);
  return json({ ...lista, acciones: ACCIONES, admins });
});
