// GET /api/inventario (emprendedores): cuánto tengo de cada material de la calculadora, mis mínimos
// y los últimos 20 movimientos (compras que se sumaron solas, lo fabricado y los ajustes)
import { inventarioDe } from "@/lib/inventario";
import { json, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await inventarioDe(usuario.id));
});
