// Cuentas que nunca confirmaron su correo: se borran 7 días después del último enlace que se les
// mandó (lo llama la corrida de cada hora, app/api/cron/cerrar-subastas). Sin confirmar no se puede
// entrar, así que no tienen nada suyo; aun así, si alguien les escribió, las denunció o tienen
// cualquier actividad, se conservan. Tampoco se tocan las suspendidas ni las de administración.
// Perfil y datos del negocio se borran en cascada, y el correo queda libre para registrarse otra vez.
import { obtenerPool } from "@/lib/db";

export const DIAS_SIN_CONFIRMAR = 7;
const LOTE = 200; // por corrida: si hay más, siguen en la próxima hora

export async function borrarCuentasSinConfirmar(): Promise<number> {
  // El enlace vence 24 horas después de mandarlo: el plazo se cuenta desde que se mandó.
  // El DELETE repite la condición: quien confirma justo en ese momento conserva su cuenta.
  const { rowCount } = await obtenerPool().query(
    `DELETE FROM usuarios WHERE correo_verificado = false AND usuario_id IN (
       SELECT u.usuario_id FROM usuarios u
       WHERE u.correo_verificado = false
         AND u.expiracion_verificacion < now() - make_interval(days => $1 - 1)
         AND u.estado_cuenta = 'Activo' AND u.eliminada_en IS NULL
         AND lower(u.tipo_rol) IN ('proveedor', 'emprendedor')
         AND NOT EXISTS (SELECT 1 FROM mensajes_chat m WHERE u.usuario_id IN (m.remitente_id, m.destinatario_id))
         AND NOT EXISTS (SELECT 1 FROM ofertas o WHERE o.proveedor_id = u.usuario_id)
         AND NOT EXISTS (SELECT 1 FROM subastas s WHERE s.proveedor_id = u.usuario_id)
         AND NOT EXISTS (SELECT 1 FROM pujas p WHERE p.emprendedor_id = u.usuario_id)
         AND NOT EXISTS (SELECT 1 FROM tratos_cerrados t WHERE u.usuario_id IN (t.proveedor_id, t.emprendedor_id))
         AND NOT EXISTS (SELECT 1 FROM calificaciones c WHERE u.usuario_id IN (c.autor_id, c.calificado_id))
         AND NOT EXISTS (SELECT 1 FROM denuncias d WHERE u.usuario_id IN (d.denunciante_id, d.denunciado_id))
       ORDER BY u.usuario_id LIMIT $2
       FOR UPDATE SKIP LOCKED)`,
    [DIAS_SIN_CONFIRMAR, LOTE]
  );
  return rowCount ?? 0;
}
