// Inventario del taller (servidor): cuánto material tiene cada emprendedor. Las compras completadas
// se suman solas (sumarCompra, desde lib/tratos.ts), lo fabricado se descuenta desde la calculadora y
// el taller puede corregir a mano. Reglas puras en lib/inventario-reglas.ts.
import type { PoolClient } from "pg";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { type Ajustes, type ClaveMaterial, type Item, MATERIALES, necesidades } from "@/lib/calculadora-reglas";
import { aUnidadDeMaterial, esMaterial, materialDeCategoria, type Motivo } from "@/lib/inventario-reglas";
import { ErrorHttp } from "@/lib/http";

type Consulta = Pick<PoolClient, "query">;

// Suma (o resta) a un material y deja el movimiento. Nunca baja de 0.
async function mover(c: Consulta, usuarioId: number, material: ClaveMaterial, cambio: number, motivo: Motivo, tratoId: number | null = null) {
  const {
    rows: [antes],
  } = await c.query<{ cantidad: string }>(
    `INSERT INTO inventario_taller (usuario_id, material) VALUES ($1, $2)
     ON CONFLICT (usuario_id, material) DO UPDATE SET usuario_id = EXCLUDED.usuario_id
     RETURNING cantidad`,
    [usuarioId, material]
  );
  const nueva = Math.max(0, Math.round((Number(antes.cantidad) + cambio) * 100) / 100);
  const real = Math.round((nueva - Number(antes.cantidad)) * 100) / 100;
  if (real === 0) return 0;
  await c.query("UPDATE inventario_taller SET cantidad = $3, actualizado_en = now() WHERE usuario_id = $1 AND material = $2", [usuarioId, material, nueva]);
  await c.query("INSERT INTO inventario_movimientos (usuario_id, material, cambio, motivo, trato_id) VALUES ($1, $2, $3, $4, $5)", [
    usuarioId,
    material,
    real,
    motivo,
    tratoId,
  ]);
  return real;
}

// Un trato que acaba de quedar Completado: si es de un material de la calculadora y trae cantidad en una
// unidad comparable, se suma al inventario de quien compró. Una sola vez por trato. Las subastas no
// guardan cantidad: esas no se suman.
export async function sumarCompra(c: Consulta, tratoId: number) {
  const {
    rows: [t],
  } = await c.query<{ emprendedor_id: number; cantidad: string | null; unidad_medida: string | null; categoria: string | null }>(
    `SELECT t.emprendedor_id, t.cantidad, t.unidad_medida,
            COALESCE(co.nombre_categoria, cp.nombre_categoria) AS categoria
     FROM tratos_cerrados t
     LEFT JOIN ofertas o ON t.tipo_origen = 'Oferta' AND o.oferta_id = t.origen_id
     LEFT JOIN categorias_materiales co ON co.categoria_id = o.categoria_id
     LEFT JOIN pedidos_cotizacion p ON t.tipo_origen = 'Cotizacion' AND p.pedido_id = t.origen_id
     LEFT JOIN categorias_materiales cp ON cp.categoria_id = p.categoria_id
     WHERE t.trato_id = $1 AND t.estado_trato = 'Completado'`,
    [tratoId]
  );
  if (!t || t.cantidad === null) return null;
  const material = materialDeCategoria(t.categoria);
  if (!material) return null;
  const cantidad = aUnidadDeMaterial(Number(t.cantidad), t.unidad_medida, material);
  if (cantidad === null) return null;
  const { rowCount } = await c.query("SELECT 1 FROM inventario_movimientos WHERE trato_id = $1 AND material = $2", [tratoId, material]);
  if (rowCount) return null;
  await mover(c, t.emprendedor_id, material, cantidad, "Compra", tratoId);
  return { material, cantidad };
}

export type Fila = { material: ClaveMaterial; nombre: string; unidad: string; cantidad: number; minimo: number | null };
export type Movimiento = { material: ClaveMaterial; cambio: number; motivo: Motivo; proveedor: string | null; fecha: string };

// Todos los materiales de la calculadora, con 0 los que nunca se anotaron
export async function inventarioDe(usuarioId: number) {
  const pool = obtenerPool();
  const { rows } = await pool.query<{ material: string; cantidad: string; minimo: string | null }>(
    "SELECT material, cantidad, minimo FROM inventario_taller WHERE usuario_id = $1",
    [usuarioId]
  );
  const guardado = new Map(rows.map((r) => [r.material, r]));
  const materiales: Fila[] = (Object.keys(MATERIALES) as ClaveMaterial[]).map((m) => ({
    material: m,
    nombre: MATERIALES[m].nombre,
    unidad: MATERIALES[m].unidad,
    cantidad: Number(guardado.get(m)?.cantidad ?? 0),
    minimo: guardado.get(m)?.minimo == null ? null : Number(guardado.get(m)!.minimo),
  }));
  const { rows: movs } = await pool.query<{ material: ClaveMaterial; cambio: string; motivo: Motivo; proveedor: string | null; fecha: string }>(
    `SELECT m.material, m.cambio, m.motivo, pr.nombre_razon_social AS proveedor, m.creado_en AS fecha
     FROM inventario_movimientos m
     LEFT JOIN tratos_cerrados t ON t.trato_id = m.trato_id
     LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = t.proveedor_id
     WHERE m.usuario_id = $1 ORDER BY m.movimiento_id DESC LIMIT 20`,
    [usuarioId]
  );
  const movimientos: Movimiento[] = movs.filter((x) => esMaterial(x.material)).map((x) => ({ ...x, cambio: Number(x.cambio) }));
  return { materiales, movimientos };
}

export async function cantidadesDe(usuarioId: number): Promise<Map<ClaveMaterial, number>> {
  const { rows } = await obtenerPool().query<{ material: ClaveMaterial; cantidad: string }>(
    "SELECT material, cantidad FROM inventario_taller WHERE usuario_id = $1",
    [usuarioId]
  );
  return new Map(rows.filter((r) => esMaterial(r.material)).map((r) => [r.material, Number(r.cantidad)]));
}

// Corrección a mano: la cantidad nueva (queda el movimiento por la diferencia) y/o el mínimo
export async function ajustar(usuarioId: number, material: ClaveMaterial, { cantidad, minimo }: { cantidad?: number; minimo?: number | null }) {
  if (cantidad === undefined && minimo === undefined) throw new ErrorHttp(400, "Mandá la cantidad o el mínimo.");
  await enTransaccion(async (c) => {
    await c.query(
      `INSERT INTO inventario_taller (usuario_id, material) VALUES ($1, $2) ON CONFLICT (usuario_id, material) DO NOTHING`,
      [usuarioId, material]
    );
    const {
      rows: [actual],
    } = await c.query<{ cantidad: string }>("SELECT cantidad FROM inventario_taller WHERE usuario_id = $1 AND material = $2 FOR UPDATE", [
      usuarioId,
      material,
    ]);
    if (cantidad !== undefined) await mover(c, usuarioId, material, cantidad - Number(actual.cantidad), "Ajuste");
    if (minimo !== undefined)
      await c.query("UPDATE inventario_taller SET minimo = $3, actualizado_en = now() WHERE usuario_id = $1 AND material = $2", [usuarioId, material, minimo]);
  });
}

// «Ya lo fabriqué»: resta lo que la calculadora dice que se usó (con el desperdicio), sin bajar de 0
export async function descontarFabricado(usuarioId: number, items: Item[], ajustes: Ajustes) {
  const usado = necesidades(items, ajustes);
  return enTransaccion(async (c) => {
    await c.query("SELECT 1 FROM inventario_taller WHERE usuario_id = $1 FOR UPDATE", [usuarioId]);
    const descontado: { material: ClaveMaterial; cantidad: number }[] = [];
    for (const n of usado) {
      const real = await mover(c, usuarioId, n.material, -n.cantidad, "Fabricado");
      if (real) descontado.push({ material: n.material, cantidad: -real });
    }
    return descontado;
  });
}
