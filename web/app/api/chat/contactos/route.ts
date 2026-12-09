// GET /api/chat/contactos: personas con quienes ya conversé. Primero las que tienen
// mensajes sin leer, luego las conversaciones más recientes.
//   ?q=texto   busca a cualquier cuenta activa por su nombre (2 letras o más, 20 resultados),
//              menos a quienes me bloquearon
//   ?id=N      una sola persona, aunque no hayamos hablado (para abrir /chat?contacto=N)
// Bloqueada: si yo bloqueé a esa persona. Nunca se incluye al propio usuario.
import { obtenerPool } from "@/lib/db";
import { conRespaldo, json } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";
import { enteroPositivo, patronLike } from "@/lib/utilidades";

const MAXIMO_BUSQUEDA = 20;

export const GET = conRespaldo([], async (req) => {
  const yo = (await exigirSesion(req)).id;
  const filtros = new URL(req.url).searchParams;
  const q = filtros.get("q")?.trim();
  const id = filtros.get("id");

  const params: unknown[] = [yo];
  let condicion = "c.otro IS NOT NULL";
  let maximo = "";
  if (id !== null) {
    const persona = enteroPositivo(id);
    if (!persona) return json([]);
    params.push(persona);
    condicion = "p.usuario_id = $2::bigint";
  } else if (q) {
    if (q.length < 2) return json([]);
    params.push(patronLike(q));
    condicion = "unaccent(p.nombre_razon_social) ILIKE unaccent($2) AND u.estado_cuenta = 'Activo' AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE b.bloqueador_id = p.usuario_id AND b.bloqueado_id = $1)";
    maximo = `LIMIT ${MAXIMO_BUSQUEDA}`;
  }

  const { rows } = await obtenerPool().query(
    `WITH conversaciones AS (
       SELECT otro, sum(sin_leer)::int AS sin_leer, max(ultimo) AS ultimo
       FROM (
         SELECT destinatario_id AS otro, 0 AS sin_leer, max(fecha_envio) AS ultimo
           FROM mensajes_chat WHERE remitente_id = $1 GROUP BY destinatario_id
         UNION ALL
         SELECT remitente_id, count(*) FILTER (WHERE es_leido = false), max(fecha_envio)
           FROM mensajes_chat WHERE destinatario_id = $1 GROUP BY remitente_id
       ) m
       GROUP BY otro
     )
     SELECT p.usuario_id AS "UsuarioID", p.nombre_razon_social AS "NombreRazonSocial", p.foto_perfil_url AS "FotoPerfilURL",
            COALESCE(u.tipo_rol, 'Usuario') AS "TipoRol",
            COALESCE(d.nombre_departamento, 'Nicaragua') AS "NombreDepartamento",
            COALESCE(c.sin_leer, 0) AS "NoLeidos", c.ultimo AS "UltimoMensaje",
            EXISTS (SELECT 1 FROM bloqueos b WHERE b.bloqueador_id = $1 AND b.bloqueado_id = p.usuario_id) AS "Bloqueada"
     FROM perfiles_usuarios p
     LEFT JOIN conversaciones c ON c.otro = p.usuario_id
     LEFT JOIN usuarios u ON p.usuario_id = u.usuario_id
     LEFT JOIN departamentos d ON p.departamento_id = d.departamento_id
     WHERE p.usuario_id <> $1 AND ${condicion}
     ORDER BY COALESCE(c.sin_leer, 0) > 0 DESC, c.ultimo DESC NULLS LAST, p.nombre_razon_social
     ${maximo}`,
    params
  );
  return json(rows);
});
