// ==========================================================================
// BLOQUEOS ENTRE PERSONAS. Vale en los dos sentidos: ninguna puede escribirle a la otra,
// pedirle una compra nueva ni pujar en sus subastas. Lo que ya empezó sigue: los tratos
// abiertos, las pujas hechas y los avisos automáticos no pasan por aquí.
// ==========================================================================
import type { Pool, PoolClient } from "pg";
import { obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { esRolAdmin } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

// Lanza 403 si una de las dos bloqueó a la otra. A quien fue bloqueado no se le dice por qué.
export async function exigirSinBloqueo(c: Pool | PoolClient, yo: number, otra: number): Promise<void> {
  const { rows } = await c.query<{ bloqueador_id: number }>(
    `SELECT bloqueador_id FROM bloqueos
     WHERE (bloqueador_id = $1 AND bloqueado_id = $2) OR (bloqueador_id = $2 AND bloqueado_id = $1)`,
    [yo, otra]
  );
  if (!rows.length) return;
  throw new ErrorHttp(
    403,
    rows.some((f) => f.bloqueador_id === yo) ? "Bloqueaste a esta persona. Desbloquéala para hacer esto." : "No puedes hacer esto con esta persona."
  );
}

export async function laBloquee(yo: number, otra: number): Promise<boolean> {
  return (await obtenerPool().query("SELECT 1 FROM bloqueos WHERE bloqueador_id = $1 AND bloqueado_id = $2", [yo, otra])).rows.length > 0;
}

// La persona de la dirección, si se puede bloquear
async function persona(yo: number, id: unknown): Promise<number> {
  const otra = enteroPositivo(id);
  if (otra === yo) throw new ErrorHttp(400, "No puedes bloquearte.");
  const {
    rows: [u],
  } = await obtenerPool().query<{ tipo_rol: string }>("SELECT tipo_rol FROM usuarios WHERE usuario_id = $1::bigint AND eliminada_en IS NULL", [otra]);
  if (!otra || !u) throw new ErrorHttp(404, "Esa persona no existe.");
  if (esRolAdmin(u.tipo_rol.toLowerCase())) throw new ErrorHttp(403, "No se puede bloquear a quien administra el sitio.");
  return otra;
}

// Para avisar antes de bloquear: los tratos a medias siguen en el dashboard
export async function situacionBloqueo(yo: number, id: unknown) {
  const otra = await persona(yo, id);
  const {
    rows: [{ n }],
  } = await obtenerPool().query<{ n: number }>(
    `SELECT count(*)::int AS n FROM tratos_cerrados
     WHERE estado_trato IN ('Pendiente', 'EnProceso')
       AND ((proveedor_id = $1 AND emprendedor_id = $2) OR (proveedor_id = $2 AND emprendedor_id = $1))`,
    [yo, otra]
  );
  return { bloqueada: await laBloquee(yo, otra), tratosAbiertos: n };
}

export async function bloquear(yo: number, id: unknown): Promise<void> {
  const otra = await persona(yo, id);
  await obtenerPool().query("INSERT INTO bloqueos (bloqueador_id, bloqueado_id) VALUES ($1, $2) ON CONFLICT DO NOTHING", [yo, otra]);
}

export async function desbloquear(yo: number, id: unknown): Promise<void> {
  await obtenerPool().query("DELETE FROM bloqueos WHERE bloqueador_id = $1 AND bloqueado_id = $2::bigint", [yo, enteroPositivo(id)]);
}
