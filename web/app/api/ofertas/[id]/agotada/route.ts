// PUT /api/ofertas/[id]/agotada { agotada: boolean }: el proveedor la marca como agotada (no
// recibe solicitudes de compra nuevas) o la vuelve a poner a la venta. Las solicitudes que ya
// tiene siguen en su dashboard. Sus compras en grupo abiertas se cancelan.
import { urlPublica } from "@/lib/config";
import { obtenerPool } from "@/lib/db";
import { cancelarGruposDeOferta } from "@/lib/grupos";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { aTodos } from "@/lib/tiempo-real";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirRoles, exigirSesion } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/ofertas/[id]/agotada">>(async (req, ctx) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "proveedor");
  const { agotada } = await leerCuerpo(req);
  if (typeof agotada !== "boolean") throw new ErrorHttp(400, "Falta decir si está agotada (true o false).");
  const ofertaId = enteroPositivo((await ctx.params).id);
  const { rows } = await obtenerPool().query<{ cantidad_disponible: string | null }>(
    "UPDATE ofertas SET agotada = $1 WHERE oferta_id = $2::bigint AND proveedor_id = $3 RETURNING cantidad_disponible",
    [agotada, ofertaId, usuario.id]
  );
  if (!rows.length) throw new ErrorHttp(404, "Esa publicación no existe o no es tuya.");
  if (agotada && ofertaId) {
    const avisos = await cancelarGruposDeOferta(obtenerPool(), ofertaId, "el proveedor la marcó como agotada");
    if (avisos.length) {
      await enviarNotificaciones(avisos, urlPublica(req));
      aTodos("grupos:cambio", { ofertaId });
    }
  }
  const sinCantidad = !agotada && rows[0].cantidad_disponible !== null && Number(rows[0].cantidad_disponible) === 0;
  return json({
    success: true,
    agotada,
    message: agotada
      ? "Marcaste la publicación como agotada."
      : sinCantidad
        ? "La volviste a poner a la venta, pero su cantidad disponible es 0: editala para indicar cuánto tenés."
        : "La publicación vuelve a estar a la venta.",
  });
});
