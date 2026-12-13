// ==========================================================================
// DENUNCIAS de publicaciones, personas y conversaciones.
// Con cada una se guarda una copia de lo denunciado, tomada de la base (nunca del navegador):
// sirve aunque después se edite o se borre. La persona denunciada no se entera ni sabe quién fue.
// ==========================================================================
import { type Autor, registrar } from "@/lib/bitacora";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { type CopiaDenuncia, type DenunciaAdmin, LARGO_DETALLE, LARGO_NOTA, MENSAJES_DENUNCIADOS, MOTIVOS, type TipoDenuncia, esMotivo } from "@/lib/denuncias-reglas";
import { ErrorHttp } from "@/lib/http";
import { limite } from "@/lib/limites";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { type Paginacion, enteroPositivo, respuestaPaginada, textoLimpio } from "@/lib/utilidades";

type Objetivo = { tipo: TipoDenuncia; denunciadoId: number; ofertaId: number | null; copia: CopiaDenuncia };

async function leerObjetivo(yo: number, b: Record<string, unknown>): Promise<Objetivo> {
  const pool = obtenerPool();
  if (b.tipo === "Publicacion") {
    const ofertaId = enteroPositivo(b.ofertaId);
    const {
      rows: [o],
    } = await pool.query("SELECT oferta_id, proveedor_id, titulo_material, descripcion, precio, unidad_medida FROM ofertas WHERE oferta_id = $1::bigint", [ofertaId]);
    if (!o) throw new ErrorHttp(404, "Esa publicación ya no existe.");
    if (o.proveedor_id === yo) throw new ErrorHttp(400, "No puedes denunciar tu propia publicación.");
    const copia = { titulo: o.titulo_material, descripcion: o.descripcion, precio: o.precio, unidad: o.unidad_medida };
    return { tipo: b.tipo, denunciadoId: o.proveedor_id, ofertaId: o.oferta_id, copia };
  }
  if (b.tipo !== "Persona" && b.tipo !== "Conversacion") throw new ErrorHttp(400, "Falta decir qué denuncias.");

  const id = enteroPositivo(b.usuarioId);
  if (id === yo) throw new ErrorHttp(400, "No puedes denunciarte.");
  const {
    rows: [u],
  } = await pool.query(
    `SELECT u.usuario_id, p.nombre_razon_social AS nombre, v.descripcion_empresa AS descripcion
     FROM usuarios u
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id
     LEFT JOIN proveedores v ON v.usuario_id = u.usuario_id
     WHERE u.usuario_id = $1::bigint AND u.eliminada_en IS NULL`,
    [id]
  );
  if (!u) throw new ErrorHttp(404, "Esa persona no existe.");
  const base = { denunciadoId: u.usuario_id as number, ofertaId: null };
  if (b.tipo === "Persona") return { ...base, tipo: b.tipo, copia: { nombre: u.nombre || "Sin nombre", descripcion: u.descripcion } };

  const { rows } = await pool.query<{ mensaje_id: number; remitente_id: number; contenido_texto: string; fecha_envio: Date; con_foto: boolean }>(
    `SELECT mensaje_id, remitente_id, contenido_texto, fecha_envio, foto_url IS NOT NULL AS con_foto FROM mensajes_chat
     WHERE (remitente_id = $1 AND destinatario_id = $2) OR (remitente_id = $2 AND destinatario_id = $1)
     ORDER BY mensaje_id DESC LIMIT ${MENSAJES_DENUNCIADOS}`,
    [yo, u.usuario_id]
  );
  if (!rows.length) throw new ErrorHttp(409, "Todavía no hay mensajes con esta persona. Puedes denunciarla desde su perfil.");
  const mensajes = rows.reverse().map((m) => ({
    suyo: m.remitente_id === u.usuario_id,
    texto: m.contenido_texto,
    fecha: m.fecha_envio.toISOString(),
    foto: m.con_foto ? `/api/chat/foto/${m.mensaje_id}` : null,
  }));
  return { ...base, tipo: b.tipo, copia: { mensajes } };
}

export async function crearDenuncia(yo: number, b: Record<string, unknown>, urlBase: string | null): Promise<void> {
  const { motivo } = b;
  const detalle = textoLimpio(b.detalle);
  if (!esMotivo(motivo)) throw new ErrorHttp(400, "Elige un motivo.");
  if (motivo === "Otro" && !detalle) throw new ErrorHttp(400, "Cuéntanos qué pasó.");
  if (detalle.length > LARGO_DETALLE) throw new ErrorHttp(400, `El detalle es demasiado largo (máximo ${LARGO_DETALLE} caracteres).`);
  const o = await leerObjetivo(yo, b);
  await limite("denuncias", `u${yo}`).consumir();

  const pool = obtenerPool();
  const {
    rows: [nueva],
  } = await pool.query<{ denuncia_id: number }>(
    `INSERT INTO denuncias (denunciante_id, denunciado_id, tipo, oferta_id, motivo, detalle, copia)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING RETURNING denuncia_id`,
    [yo, o.denunciadoId, o.tipo, o.ofertaId, motivo, detalle || null, JSON.stringify(o.copia)]
  );
  if (!nueva) throw new ErrorHttp(409, "Ya enviaste esta denuncia y la estamos revisando.");

  // Sin nombres: el aviso y el correo quedan guardados fuera de la denuncia
  const { rows: admins } = await pool.query<{ usuario_id: number }>(
    `SELECT usuario_id FROM usuarios
     WHERE lower(tipo_rol) IN ('administrador', 'admin') AND estado_cuenta = 'Activo' AND eliminada_en IS NULL AND usuario_id <> ALL($1)`,
    [[o.denunciadoId, yo]]
  );
  const mensaje = `Motivo: ${MOTIVOS[motivo]}. Revísala en el panel de administración.`;
  await enviarNotificaciones(
    admins.map((a) => ({
      usuarioId: a.usuario_id,
      tipo: "DenunciaRecibida",
      mensaje,
      enlace: "/admin#denuncias",
      referenciaId: nueva.denuncia_id,
      correo: { parrafos: [mensaje], textoBoton: "Ver las denuncias" },
    })),
    urlBase
  );
}

// Las pendientes primero, de la más vieja a la más nueva; después las revisadas, las últimas primero.
// Un administrador no ve las denuncias contra su propia cuenta.
export async function listarDenuncias(adminId: number, p: Paginacion) {
  const pool = obtenerPool();
  const {
    rows: [n],
  } = await pool.query<{ total: number; pendientes: number }>(
    "SELECT count(*)::int AS total, (count(*) FILTER (WHERE estado = 'Pendiente'))::int AS pendientes FROM denuncias WHERE denunciado_id <> $1",
    [adminId]
  );
  const { rows } = await pool.query<DenunciaAdmin>(
    `SELECT d.denuncia_id AS id, d.tipo, d.motivo, d.detalle, d.copia, d.estado, d.nota, d.creada_en AS creada, d.revisada_en AS revisada,
            quien.nombre_razon_social AS denunciante, d.denunciado_id AS "denunciadoId",
            COALESCE(a.nombre_razon_social, 'Sin nombre') AS denunciado, COALESCE(u.estado_cuenta, 'Activo') AS "estadoCuenta",
            u.eliminada_en IS NOT NULL AS "cuentaEliminada",
            (SELECT count(DISTINCT x.denunciante_id)::int FROM denuncias x WHERE x.denunciado_id = d.denunciado_id) AS "personasQueDenunciaron",
            (SELECT o.oferta_id FROM ofertas o WHERE o.oferta_id = d.oferta_id) AS "ofertaId"
     FROM denuncias d
     JOIN usuarios u ON u.usuario_id = d.denunciado_id
     LEFT JOIN perfiles_usuarios a ON a.usuario_id = d.denunciado_id
     LEFT JOIN perfiles_usuarios quien ON quien.usuario_id = d.denunciante_id
     WHERE d.denunciado_id <> $1
     ORDER BY d.estado = 'Pendiente' DESC, CASE WHEN d.estado = 'Pendiente' THEN d.denuncia_id END, d.revisada_en DESC, d.denuncia_id
     LIMIT $2 OFFSET $3`,
    [adminId, p.porPagina, p.offset]
  );
  return { ...respuestaPaginada(rows, n.total, p), pendientes: n.pendientes };
}

export async function revisarDenuncia(autor: Autor, id: unknown, b: Record<string, unknown>): Promise<void> {
  const adminId = autor.adminId;
  const nota = textoLimpio(b.nota);
  if (b.estado !== "Resuelta" && b.estado !== "Descartada") throw new ErrorHttp(400, "Estado no válido. Valores admitidos: Resuelta, Descartada.");
  if (nota.length > LARGO_NOTA) throw new ErrorHttp(400, `La nota es demasiado larga (máximo ${LARGO_NOTA} caracteres).`);
  const pool = obtenerPool();
  const denunciaId = enteroPositivo(id);
  const d = await enTransaccion(async (c) => {
    const {
      rows: [d],
    } = await c.query<{ denunciante_id: number | null; denunciado_id: number; tipo: string; motivo: string }>(
      `UPDATE denuncias SET estado = $2, nota = $3, revisada_por = $4, revisada_en = now()
       WHERE denuncia_id = $1::bigint AND estado = 'Pendiente' AND denunciado_id <> $4 RETURNING denunciante_id, denunciado_id, tipo, motivo`,
      [denunciaId, b.estado, nota || null, adminId]
    );
    if (!d) {
      const { rows } = await c.query("SELECT 1 FROM denuncias WHERE denuncia_id = $1::bigint AND denunciado_id <> $2", [denunciaId, adminId]);
      throw rows.length ? new ErrorHttp(409, "Esa denuncia ya fue revisada.") : new ErrorHttp(404, "Esa denuncia no existe.");
    }
    // Si alguna de las dos cuentas se eliminó, la copia solo esperaba esta revisión
    await c.query(
      `UPDATE denuncias d SET copia = NULL, detalle = NULL
       WHERE denuncia_id = $1 AND EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario_id IN (d.denunciante_id, d.denunciado_id) AND u.eliminada_en IS NOT NULL)`,
      [denunciaId]
    );
    await registrar(c, autor, {
      accion: "denuncia_revisar",
      objetivo: "Denuncia",
      objetivoId: denunciaId,
      usuarioId: d.denunciado_id,
      detalle: { estado: b.estado, tipo: d.tipo, motivo: d.motivo, nota: nota || null },
    });
    return d;
  });
  const { rows: activa } = await pool.query("SELECT 1 FROM usuarios WHERE usuario_id = $1 AND eliminada_en IS NULL", [d.denunciante_id]);
  if (!activa.length) return;
  await enviarNotificaciones([
    {
      usuarioId: d.denunciante_id!,
      tipo: "DenunciaRevisada",
      mensaje: "Gracias por avisarnos. Por privacidad no contamos qué se decidió.",
      referenciaId: denunciaId,
    },
  ]);
}

export async function limpiarCopiasViejas(): Promise<number> {
  const { rowCount } = await obtenerPool().query(
    `UPDATE denuncias SET copia = NULL, detalle = NULL
     WHERE revisada_en < now() - interval '6 months' AND (copia IS NOT NULL OR detalle IS NOT NULL)`
  );
  return rowCount ?? 0;
}
