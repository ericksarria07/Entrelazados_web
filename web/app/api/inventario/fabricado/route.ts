// POST /api/inventario/fabricado (emprendedores): { items, ajustes } — «Ya lo fabriqué» en la
// calculadora: resta del inventario lo que se usó (la misma cuenta de la calculadora, con el
// desperdicio). Nunca deja un material en negativo.
import { leerAjustes, leerItems } from "@/lib/calculadora-reglas";
import { descontarFabricado, inventarioDe } from "@/lib/inventario";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  const body = await leerCuerpo(req);
  const leidos = leerItems(body.items);
  if ("error" in leidos) throw new ErrorHttp(400, leidos.error);
  const descontado = await descontarFabricado(usuario.id, leidos.items, leerAjustes(body.ajustes));
  return json({ descontado, ...(await inventarioDe(usuario.id)) });
});
