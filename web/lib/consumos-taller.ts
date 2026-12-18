// Consumos del taller para la calculadora: lo que cada cuenta usa de cada material por par o pieza,
// guardado para no escribirlo cada vez. Solo se guarda lo distinto del ejemplo (consumosAGuardar).
import { enTransaccion, obtenerPool } from "@/lib/db";
import {
  type Ajustes,
  consumosAGuardar,
  leerAjustes,
} from "@/lib/calculadora-reglas";

// { "botas.cuero": 4.6, ... } por par o pieza (leerAjustes descarta lo que ya no está en la tabla)
export async function misConsumos(usuarioId: number): Promise<Ajustes> {
  const { rows } = await obtenerPool().query<{
    producto: string;
    material: string;
    cantidad: string;
  }>(
    "SELECT producto, material, cantidad FROM consumos_taller WHERE usuario_id = $1",
    [usuarioId],
  );
  return leerAjustes(
    Object.fromEntries(
      rows.map((r) => [`${r.producto}.${r.material}`, Number(r.cantidad)]),
    ),
  );
}

// Reemplaza lo guardado de los productos que vienen en los ajustes; los demás productos no se tocan
export async function guardarConsumos(usuarioId: number, ajustes: Ajustes) {
  const { productos, filas } = consumosAGuardar(ajustes);
  if (!productos.length) return;
  await enTransaccion(async (c) => {
    await c.query(
      "DELETE FROM consumos_taller WHERE usuario_id = $1 AND producto = ANY($2)",
      [usuarioId, productos],
    );
    for (const f of filas) {
      await c.query(
        "INSERT INTO consumos_taller (usuario_id, producto, material, cantidad) VALUES ($1, $2, $3, $4)",
        [usuarioId, f.producto, f.material, f.cantidad],
      );
    }
  });
}
