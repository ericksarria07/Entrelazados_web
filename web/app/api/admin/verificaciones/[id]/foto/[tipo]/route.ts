// GET /api/admin/verificaciones/[usuarioId]/foto/identidad|selfie: un documento de la
// verificación (lib/verificacion.ts). Solo administradores; nunca se guarda en la caché.
import { ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";
import { leerDocumento } from "@/lib/verificacion";
import { esTipoDocumento } from "@/lib/verificacion-reglas";

const noEncontrada = () => new Response("No encontrada", { status: 404, headers: { "Cache-Control": "private, no-store" } });

export const GET = ruta<RouteContext<"/api/admin/verificaciones/[id]/foto/[tipo]">>(async (req, ctx) => {
  await exigirAdmin(req);
  const { id, tipo } = await ctx.params;
  const usuarioId = enteroPositivo(id);
  if (!usuarioId || !esTipoDocumento(tipo)) return noEncontrada();
  const foto = await leerDocumento(usuarioId, tipo);
  if (!foto) return noEncontrada();
  return new Response(foto.cuerpo, {
    headers: {
      "Content-Type": foto.tipo,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline",
    },
  });
});
