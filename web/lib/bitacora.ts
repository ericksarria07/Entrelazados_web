// ==========================================================================
// BITÁCORA DE ADMINISTRACIÓN: qué hizo cada administrador, sobre quién y cuándo.
//
//   const quien = autorDe(req, admin);
//   await enTransaccion(async (c) => {
//     ...la acción...
//     await registrar(c, quien, { accion: "usuario_correo", objetivo: "Usuario", objetivoId: id, usuarioId: id, detalle: { antes, despues } });
//   });
//
// Va con el mismo cliente de la transacción: si la acción falla, no queda registro, y si el registro
// falla, la acción se deshace. La lista sale en GET /api/admin/bitacora y se borra a los 2 años.
// Las reglas sin base de datos están en lib/bitacora-reglas.ts.
// ==========================================================================
import type { Pool, PoolClient } from "pg";
import { obtenerPool } from "@/lib/db";
import { ipDe } from "@/lib/limites";
import { type Accion, ANIOS_CONSERVACION, type Filtros, type Objetivo, limpiarDetalle, textoAccion } from "@/lib/bitacora-reglas";
import { type Paginacion, respuestaPaginada } from "@/lib/utilidades";

export type Autor = { adminId: number; ip: string | null };
export type Registro = { accion: Accion; objetivo: Objetivo; objetivoId?: number | null; usuarioId?: number | null; detalle?: Record<string, unknown> };

export const autorDe = (req: Request, admin: { id: number }): Autor => ({ adminId: admin.id, ip: ipDe(req).slice(0, 64) });

export async function registrar(c: PoolClient | Pool, autor: Autor, r: Registro): Promise<void> {
  await c.query(
    `INSERT INTO bitacora_admin (admin_id, accion, objetivo_tipo, objetivo_id, usuario_id, detalle, ip) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [autor.adminId, r.accion, r.objetivo, r.objetivoId ?? null, r.usuarioId ?? null, JSON.stringify(limpiarDetalle(r.detalle ?? {})), autor.ip]
  );
}

export type RegistroBitacora = {
  id: number;
  fecha: string;
  adminId: number | null;
  admin: string | null;
  accion: string;
  texto: string;
  objetivo: string;
  objetivoId: number | null;
  usuarioId: number | null;
  usuario: string | null;
  detalle: Record<string, unknown>;
  ip: string | null;
};

// Para el panel y el Excel: el más reciente primero. Las fechas se toman en hora de Nicaragua
export async function listarBitacora(f: Filtros, p: Paginacion) {
  const params: unknown[] = [];
  const v = (valor: unknown) => `$${params.push(valor)}`;
  const condiciones: string[] = [];
  if (f.adminId) condiciones.push(`b.admin_id = ${v(f.adminId)}`);
  if (f.accion) condiciones.push(`b.accion = ${v(f.accion)}`);
  if (f.usuarioId) condiciones.push(`b.usuario_id = ${v(f.usuarioId)}`);
  // ::timestamp (sin zona) y después AT TIME ZONE: la medianoche de ese día en Managua. Sin el cast,
  // Postgres toma la fecha como medianoche UTC y el día queda corrido 6 horas
  if (f.desde) condiciones.push(`b.creada_en >= (${v(f.desde)}::date::timestamp AT TIME ZONE 'America/Managua')`);
  if (f.hasta) condiciones.push(`b.creada_en < ((${v(f.hasta)}::date + 1)::timestamp AT TIME ZONE 'America/Managua')`);
  const where = condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : "";
  const filtro = [...params];
  const pool = obtenerPool();
  const nombre = (col: string) =>
    `(SELECT COALESCE(p.nombre_razon_social, u.correo_electronico) FROM usuarios u LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id WHERE u.usuario_id = ${col})`;
  const [{ rows }, { rows: conteo }] = await Promise.all([
    pool.query<Omit<RegistroBitacora, "texto">>(
      `SELECT b.registro_id AS id, b.creada_en AS fecha, b.admin_id AS "adminId", ${nombre("b.admin_id")} AS admin,
              b.accion, b.objetivo_tipo AS objetivo, b.objetivo_id AS "objetivoId", b.usuario_id AS "usuarioId",
              ${nombre("b.usuario_id")} AS usuario, b.detalle, b.ip
       FROM bitacora_admin b ${where}
       ORDER BY b.creada_en DESC, b.registro_id DESC
       LIMIT ${v(p.porPagina)} OFFSET ${v(p.offset)}`,
      params
    ),
    pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM bitacora_admin b ${where}`, filtro),
  ]);
  const datos: RegistroBitacora[] = rows.map((r) => ({ ...r, texto: textoAccion(r.accion) }));
  return respuestaPaginada(datos, conteo[0].total, p);
}

// Los administradores que aparecen en la bitácora, para el filtro del panel
export async function adminsDeLaBitacora() {
  const { rows } = await obtenerPool().query<{ id: number; nombre: string }>(
    `SELECT DISTINCT b.admin_id AS id, COALESCE(p.nombre_razon_social, u.correo_electronico) AS nombre
     FROM bitacora_admin b JOIN usuarios u ON u.usuario_id = b.admin_id LEFT JOIN perfiles_usuarios p ON p.usuario_id = b.admin_id
     ORDER BY nombre`
  );
  return rows;
}

// La corrida de cada hora: borra lo de hace más de 2 años
export async function limpiarBitacoraVieja(): Promise<number> {
  const { rowCount } = await obtenerPool().query(`DELETE FROM bitacora_admin WHERE creada_en < now() - make_interval(years => $1)`, [ANIOS_CONSERVACION]);
  return rowCount ?? 0;
}
