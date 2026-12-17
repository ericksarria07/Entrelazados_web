// ==========================================================================
// SEGUIR A UN PROVEEDOR: un emprendedor sigue a un proveedor y recibe un aviso cada vez que
// publica algo (lib/favoritos.ts, avisarNuevaPublicacion). El proveedor ve cuántos lo siguen,
// no quiénes. Los bloqueos valen: no se puede seguir a quien te bloqueó ni a quien bloqueaste.
// ==========================================================================
import { exigirSinBloqueo } from "@/lib/bloqueos";
import { obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { enteroPositivo } from "@/lib/utilidades";

export type Seguido = {
  proveedorId: number;
  nombre: string;
  foto: string | null;
  departamento: string | null;
  publicaciones: number;
  desde: string;
};

const noExiste = () => new ErrorHttp(404, "Ese proveedor no existe o ya no está activo.");

export async function seguir(yo: number, idProveedor: unknown) {
  const proveedorId = enteroPositivo(idProveedor);
  if (!proveedorId) throw noExiste();
  if (proveedorId === yo) throw new ErrorHttp(400, "No podés seguirte a vos mismo.");
  const pool = obtenerPool();
  const {
    rows: [p],
  } = await pool.query<{ tipo_rol: string }>(
    "SELECT tipo_rol FROM usuarios WHERE usuario_id = $1 AND estado_cuenta = 'Activo' AND eliminada_en IS NULL",
    [proveedorId]
  );
  if (!p) throw noExiste();
  if (p.tipo_rol.toLowerCase() !== "proveedor") throw new ErrorHttp(400, "Solo se puede seguir a proveedores.");
  await exigirSinBloqueo(pool, yo, proveedorId);
  const r = await pool.query("INSERT INTO seguimientos (seguidor_id, proveedor_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [yo, proveedorId]);
  return { proveedorId, nuevo: (r.rowCount ?? 0) > 0, seguidores: await cuantosSeguidores(proveedorId) };
}

export async function dejarDeSeguir(yo: number, idProveedor: unknown) {
  const proveedorId = enteroPositivo(idProveedor);
  if (!proveedorId) return { proveedorId: null, borrado: false, seguidores: 0 };
  const r = await obtenerPool().query("DELETE FROM seguimientos WHERE seguidor_id = $1 AND proveedor_id = $2", [yo, proveedorId]);
  return { proveedorId, borrado: (r.rowCount ?? 0) > 0, seguidores: await cuantosSeguidores(proveedorId) };
}

// Solo los proveedores activos: si uno está suspendido, vuelve a aparecer cuando lo reactiven
export async function listarSeguidos(yo: number): Promise<Seguido[]> {
  const { rows } = await obtenerPool().query(
    `SELECT s.proveedor_id AS "proveedorId", COALESCE(pr.nombre_razon_social, 'Proveedor') AS nombre,
            pr.foto_perfil_url AS foto, d.nombre_departamento AS departamento, s.creado_en AS desde,
            (SELECT count(*)::int FROM ofertas o WHERE o.proveedor_id = s.proveedor_id) AS publicaciones
     FROM seguimientos s
     JOIN usuarios u ON u.usuario_id = s.proveedor_id AND u.estado_cuenta = 'Activo'
     LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = s.proveedor_id
     LEFT JOIN departamentos d ON d.departamento_id = pr.departamento_id
     WHERE s.seguidor_id = $1
     ORDER BY s.creado_en DESC`,
    [yo]
  );
  return rows as Seguido[];
}

export async function cuantosSeguidores(proveedorId: number): Promise<number> {
  const {
    rows: [{ n }],
  } = await obtenerPool().query<{ n: number }>("SELECT count(*)::int AS n FROM seguimientos WHERE proveedor_id = $1", [proveedorId]);
  return n;
}

// Para el botón Seguir de una página: si quien mira ya lo sigue y cuántos lo siguen
export async function situacionSeguimiento(yo: number | null, proveedorId: number) {
  const { rows } = await obtenerPool().query<{ n: number; sigo: boolean }>(
    `SELECT count(*)::int AS n, COALESCE(bool_or(seguidor_id = $2), false) AS sigo FROM seguimientos WHERE proveedor_id = $1`,
    [proveedorId, yo ?? 0]
  );
  return { seguidores: rows[0].n, loSigo: rows[0].sigo };
}
