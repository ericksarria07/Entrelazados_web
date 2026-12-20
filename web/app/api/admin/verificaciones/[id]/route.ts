// PUT /api/admin/verificaciones/[usuarioId] { aprobar: true } o { aprobar: false, motivo }:
// revisar los documentos de un proveedor. Se le avisa del resultado (lib/verificacion.ts).
import { autorDe } from "@/lib/bitacora";
import { urlPublica } from "@/lib/config";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";
import { revisarVerificacion } from "@/lib/verificacion";

export const PUT = ruta<RouteContext<"/api/admin/verificaciones/[id]">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const usuarioId = enteroPositivo((await ctx.params).id);
  if (!usuarioId) throw new ErrorHttp(404, "No encontramos esa verificación.");
  const resultado = await revisarVerificacion(autorDe(req, admin), usuarioId, await leerCuerpo(req), urlPublica(req));
  return json({
    success: true,
    estado: resultado,
    message: resultado === "verificado" ? "Proveedor verificado: le avisamos." : "Verificación rechazada: le avisamos con el motivo.",
  });
});
