// PUT /api/admin/usuarios/[id]/estado { nuevoEstado: 'Activo' | 'Inactivo' | 'Suspendido', motivo?, dias? }
// Para suspender hace falta el motivo (10 a 300 caracteres, la persona lo ve al entrar y le llega
// por correo); con dias (1 a 90) la suspensión es temporal y la corrida de cada hora la levanta.
// Suspendida, la cuenta pierde el acceso al instante (exigirSesion revisa el estado en cada
// petición) y se le cortan los avisos en tiempo real. Al cambiar a otro estado se borra el motivo.
import { autorDe } from "@/lib/bitacora";
import { urlPublica } from "@/lib/config";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { cambiarEstadoCuenta } from "@/lib/suspension";
import { enteroPositivo } from "@/lib/utilidades";

export const PUT = ruta<RouteContext<"/api/admin/usuarios/[id]/estado">>(async (req, ctx) => {
  const admin = await exigirAdmin(req);
  const body = await leerCuerpo(req);
  if (typeof body.nuevoEstado !== "string") throw new ErrorHttp(400, "Estado no válido. Valores admitidos: Activo, Inactivo, Suspendido.");
  const usuarioId = enteroPositivo((await ctx.params).id);
  if (!usuarioId) throw new ErrorHttp(404, "Usuario no encontrado.");
  const r = await cambiarEstadoCuenta(usuarioId, body.nuevoEstado, body, urlPublica(req), autorDe(req, admin));
  return json({ success: true, ...r });
});
