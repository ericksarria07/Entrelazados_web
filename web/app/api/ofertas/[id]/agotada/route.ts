// PUT /api/ofertas/[id]/agotada { agotada: boolean }: el proveedor la marca como agotada (no
// recibe solicitudes de compra nuevas) o la vuelve a poner a la venta. Las solicitudes que ya
// tiene siguen en su dashboard.
import { obtenerPool } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/ofertas/[id]/agotada">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "proveedor");
  const { agotada } = await leerCuerpo(req);
  if (typeof agotada !== "boolean") throw new ErrorHttp(400, "Falta decir si está agotada (true o false).");
  const { rows } = await obtenerPool().query<{ cantidad_disponible: string | null }>(
    "UPDATE ofertas SET agotada = $1 WHERE oferta_id = $2::bigint AND proveedor_id = $3 RETURNING cantidad_disponible",
    [agotada, enteroPositivo((await ctx.params).id), usuario.id]
  );
  if (!rows.length) throw new ErrorHttp(404, "Esa publicación no existe o no es tuya.");
  const sinCantidad = !agotada && rows[0].cantidad_disponible !== null && Number(rows[0].cantidad_disponible) === 0;
  return json({
    success: true,
    agotada,
    message: agotada
      ? "Marcaste la publicación como agotada."
      : sinCantidad
        ? "La volviste a poner a la venta, pero su cantidad disponible es 0: edítala para indicar cuánto tienes."
        : "La publicación vuelve a estar a la venta.",
  });
});
