// GET /api/chat/mensajes?destinatarioId=: los últimos 50 mensajes con esa persona, del más
// viejo al más nuevo, y marca como leídos los que me envió.
//   &antes=mensajeId   los 50 anteriores a ese mensaje (no marca nada como leído)
// Solo se pueden leer conversaciones en las que participa el usuario de la sesión.
import { MENSAJES_POR_PAGINA } from "@/lib/cliente/chat";
import { obtenerPool } from "@/lib/db";
import { conRespaldo, json } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

const ID_MAXIMO = 2147483647; // integer de Postgres

export const GET = conRespaldo([], async (req) => {
  const yo = (await exigirSesion(req)).id;
  const filtros = new URL(req.url).searchParams;
  const texto = filtros.get("destinatarioId");
  if (!texto) return json({ message: "Faltan identificadores de usuario." }, 400);
  const otro = enteroPositivo(texto);
  if (!otro || otro > ID_MAXIMO) return json([]);
  const textoAntes = filtros.get("antes");
  const antes = textoAntes === null ? null : enteroPositivo(textoAntes);
  if (textoAntes !== null && (!antes || antes > ID_MAXIMO)) return json({ message: "El mensaje de referencia no es válido." }, 400);

  const pool = obtenerPool();
  // Abrir la conversación marca como leídos los mensajes que me envió esa persona
  if (!antes) {
    await pool
      .query(
        "UPDATE mensajes_chat SET es_leido = true, fecha_lectura = now() WHERE remitente_id = $1 AND destinatario_id = $2 AND es_leido = false",
        [otro, yo]
      )
      .catch((err) => console.error("⚠️ No se pudieron marcar los mensajes como leídos:", err.message));
  }
  // Una consulta por sentido: así las dos leen solo sus últimas filas de idx_mensajes_conversacion
  const sentido = (de: string, para: string) =>
    `(SELECT * FROM mensajes_chat WHERE remitente_id = ${de} AND destinatario_id = ${para} AND mensaje_id < $3
      ORDER BY mensaje_id DESC LIMIT ${MENSAJES_POR_PAGINA})`;
  const { rows } = await pool.query(
    `SELECT mensaje_id AS "MensajeID", remitente_id AS "RemitenteID", destinatario_id AS "DestinatarioID",
            contenido_texto AS "ContenidoTexto", fecha_envio AS "FechaEnvio", es_leido AS "EsLeido",
            foto_url IS NOT NULL AS "ConFoto"
     FROM (${sentido("$1", "$2")} UNION ALL ${sentido("$2", "$1")}) m
     ORDER BY mensaje_id DESC LIMIT ${MENSAJES_POR_PAGINA}`,
    [yo, otro, antes ?? ID_MAXIMO]
  );
  // La foto se pide aparte, con la sesión: nunca sale el pathname guardado
  return json(rows.reverse().map((m) => ({ ...m, EsLeido: !!m.EsLeido, Foto: m.ConFoto ? `/api/chat/foto/${m.MensajeID}` : null, ConFoto: undefined })));
});
