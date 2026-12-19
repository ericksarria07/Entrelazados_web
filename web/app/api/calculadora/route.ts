// POST /api/calculadora (pública): { items: [{ producto, cantidad }], ajustes? } -> cuánto material
// hace falta (tabla fija, lib/calculadora-reglas.ts) y las publicaciones del mercado para cada uno.
// Con sesión, ordenadas por distancia a quien pregunta; sin sesión, por precio. El emprendedor
// ve además lo que tiene en su inventario (tengo) y lo que le falta (falta).
import { calcular } from "@/lib/calculadora";
import { cantidadesDe } from "@/lib/inventario";
import { leerAjustes, leerItems } from "@/lib/calculadora-reglas";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion, traeSesion, type Usuario } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  // Pública: una sesión vencida cuenta como no tener sesión
  let usuario: Usuario | null = null;
  if (traeSesion(req)) {
    usuario = await exigirSesion(req).catch((err) => {
      if (err instanceof ErrorHttp && err.status < 500) return null;
      throw err;
    });
  }
  const body = await leerCuerpo(req);
  const leidos = leerItems(body.items);
  if ("error" in leidos) throw new ErrorHttp(400, leidos.error);
  // El emprendedor ve lo que ya tiene en su inventario y las opciones para lo que le falta
  const inventario = usuario && usuario.rol.toLowerCase() === "emprendedor" ? await cantidadesDe(usuario.id) : null;
  return json(await calcular(leidos.items, leerAjustes(body.ajustes), usuario?.id ?? null, inventario));
});
