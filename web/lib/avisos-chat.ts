// ==========================================================================
// CORREO POR MENSAJES SIN LEER
// La corrida de cada hora (app/api/cron/cerrar-subastas) avisa por correo a quien tiene
// mensajes del chat sin leer desde hace más de 1 hora. Reglas:
// - como mucho un correo al día por persona, y solo por mensajes llegados después del
//   último aviso (los mismos mensajes nunca avisan dos veces);
// - nunca lleva el texto ni quién escribió: solo cuántos mensajes y de cuántas personas;
// - no cuenta los mensajes de alguien que la persona bloqueó;
// - solo cuentas activas, con el correo confirmado y el aviso encendido (Mi perfil).
// ==========================================================================
import { correoConfigurado, enviarAviso } from "@/lib/correo";
import { correoSinLeer } from "@/lib/avisos-chat-reglas";
import { obtenerPool } from "@/lib/db";

export const ESPERA_AVISO_CHAT = "1 hour";
export const ENTRE_AVISOS_CHAT = "24 hours";
const POR_CORRIDA = 200;

// Quiénes tienen mensajes por los que toca avisar, con cuántos mensajes y de cuántas personas
const PENDIENTES = `
  SELECT m.destinatario_id AS id, count(*)::int AS mensajes, count(DISTINCT m.remitente_id)::int AS personas
  FROM mensajes_chat m
  JOIN usuarios u ON u.usuario_id = m.destinatario_id
  WHERE m.es_leido IS NOT TRUE
    AND m.fecha_envio < now() - $1::interval
    AND u.avisos_chat_correo AND u.estado_cuenta = 'Activo' AND u.correo_verificado AND u.eliminada_en IS NULL
    AND (u.ultimo_aviso_chat IS NULL OR (u.ultimo_aviso_chat < now() - $2::interval AND m.fecha_envio > u.ultimo_aviso_chat))
    AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE b.bloqueador_id = m.destinatario_id AND b.bloqueado_id = m.remitente_id)
  GROUP BY m.destinatario_id
  ORDER BY min(m.fecha_envio)
  LIMIT ${POR_CORRIDA}`;

// Marca a quiénes avisar (en la misma consulta, para que dos corridas a la vez no avisen dos
// veces) y manda los correos. Sin correo configurado no marca a nadie y solo devuelve a quiénes
// les tocaría (así lo revisan las pruebas de la API).
export async function avisarMensajesSinLeer(base: string): Promise<{ enviados: number; sinCorreo?: number[] }> {
  const pool = obtenerPool();
  if (!correoConfigurado()) {
    const { rows } = await pool.query<{ id: number }>(PENDIENTES, [ESPERA_AVISO_CHAT, ENTRE_AVISOS_CHAT]);
    return { enviados: 0, sinCorreo: rows.map((r) => Number(r.id)) };
  }
  const { rows } = await pool.query<{ correo: string; mensajes: number; personas: number }>(
    `WITH pendientes AS (${PENDIENTES})
     UPDATE usuarios u SET ultimo_aviso_chat = now()
     FROM pendientes p
     WHERE u.usuario_id = p.id AND (u.ultimo_aviso_chat IS NULL OR u.ultimo_aviso_chat < now() - $2::interval)
     RETURNING u.correo_electronico AS correo, p.mensajes, p.personas`,
    [ESPERA_AVISO_CHAT, ENTRE_AVISOS_CHAT]
  );
  const resultados = await Promise.allSettled(rows.map((r) => enviarAviso(r.correo, correoSinLeer(r.mensajes, r.personas, base))));
  const fallidos = resultados.filter((r) => r.status === "rejected").length;
  if (fallidos) console.error(`❌ ${fallidos} de ${rows.length} correos de mensajes sin leer no se enviaron`);
  return { enviados: rows.length - fallidos };
}

// Encender o apagar el aviso desde Mi perfil
export async function cambiarAvisosChat(usuarioId: number, encendido: boolean) {
  await obtenerPool().query("UPDATE usuarios SET avisos_chat_correo = $1 WHERE usuario_id = $2", [encendido, usuarioId]);
}
