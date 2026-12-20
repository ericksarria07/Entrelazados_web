// Calculadora de materiales (servidor): a las cantidades de lib/calculadora-reglas.ts les suma las
// publicaciones disponibles del mercado para cada material, con el precio por cantidad aplicado.
// Con sesión, las más cercanas primero; sin sesión, las más baratas.
import { obtenerPool } from "@/lib/db";
import { distanciasA } from "@/lib/distancias";
import {
  type Ajustes,
  cantidadEnOferta,
  type ClaveMaterial,
  factorDeUnidad,
  type Item,
  MATERIALES,
  type Necesidad,
  necesidades,
} from "@/lib/calculadora-reglas";
import { faltante } from "@/lib/inventario-reglas";
import { escalonesGuardados, precioPorCantidad } from "@/lib/volumen-reglas";

const POR_MATERIAL = 3;

export type Opcion = {
  ofertaId: number;
  titulo: string;
  proveedorId: number;
  proveedor: string;
  departamento: string | null;
  unidad: string;
  km: number | null;
  // En la unidad de la publicación; null si su unidad no se puede comparar (p. ej. «por carrete»)
  cantidad: number | null;
  precioUnitario: number;
  porVolumen: boolean;
  subtotal: number | null;
  // El próximo precio por cantidad que no se alcanza solo: con otros talleres se puede llegar (compra en grupo)
  escalonSiguiente: { desde: number; precio: number } | null;
};
// Con inventario (emprendedor con sesión): tengo = lo que ya hay y falta = lo que hay que comprar.
// Las opciones del mercado se calculan sobre lo que falta.
export type Resultado = Necesidad & { tengo: number | null; falta: number; opciones: Opcion[] };

type Fila = {
  oferta_id: number;
  titulo_material: string;
  precio: string;
  unidad_medida: string;
  escalones_precio: unknown;
  cantidad_disponible: string | null;
  proveedor_id: number;
  proveedor: string | null;
  departamento: string | null;
  categoria: string;
};

export async function calcular(items: Item[], ajustes: Ajustes, usuarioId: number | null, inventario: Map<ClaveMaterial, number> | null = null) {
  const lista = necesidades(items, ajustes);
  const { rows } = await obtenerPool().query<Fila>(
    `SELECT o.oferta_id, o.titulo_material, o.precio, o.unidad_medida, o.escalones_precio, o.cantidad_disponible,
            o.proveedor_id, p.nombre_razon_social AS proveedor, d.nombre_departamento AS departamento,
            c.nombre_categoria AS categoria
     FROM ofertas o
     JOIN usuarios u ON u.usuario_id = o.proveedor_id
     JOIN categorias_materiales c ON c.categoria_id = o.categoria_id
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = o.proveedor_id
     LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
     WHERE NOT o.agotada AND (o.cantidad_disponible IS NULL OR o.cantidad_disponible > 0)
       AND u.estado_cuenta = 'Activo' AND u.eliminada_en IS NULL
       ${usuarioId ? "AND o.proveedor_id <> $1" : ""}`,
    usuarioId ? [usuarioId] : []
  );
  const distancias = usuarioId ? await distanciasA(usuarioId, [...new Set(rows.map((r) => r.proveedor_id))]) : new Map();

  const resultados: Resultado[] = lista.map((n) => {
    const tengo = inventario ? (inventario.get(n.material) ?? 0) : null;
    const falta = tengo === null ? n.cantidad : faltante(n.cantidad, tengo);
    if (falta === 0) return { ...n, tengo, falta, opciones: [] };
    const opciones = rows
      .filter((r) => MATERIALES[n.material as ClaveMaterial].categoria.test(r.categoria))
      .map((r): Opcion => {
        const base = Number(r.precio);
        const factor = factorDeUnidad(n.unidad, r.unidad_medida);
        const cantidad = factor === null ? null : cantidadEnOferta(falta, factor);
        const escalones = escalonesGuardados(r.escalones_precio);
        const { precio, escalon } = cantidad === null ? { precio: base, escalon: null } : precioPorCantidad(base, escalones, cantidad);
        return {
          ofertaId: r.oferta_id,
          titulo: r.titulo_material,
          proveedorId: r.proveedor_id,
          proveedor: r.proveedor ?? "Proveedor",
          departamento: r.departamento,
          unidad: r.unidad_medida,
          km: distancias.get(r.proveedor_id)?.km ?? null,
          cantidad,
          precioUnitario: precio,
          porVolumen: escalon !== null,
          subtotal: cantidad === null ? null : Math.round(precio * cantidad * 100) / 100,
          escalonSiguiente: cantidad === null ? null : (escalones.find((e) => e.desde > cantidad && e.precio < precio) ?? null),
        };
      })
      // Primero las que se pueden sumar al total; después, las más cercanas (o las más baratas)
      .sort(
        (a, b) =>
          Number(a.subtotal === null) - Number(b.subtotal === null) ||
          (usuarioId ? (a.km ?? Infinity) - (b.km ?? Infinity) : 0) ||
          (a.subtotal ?? a.precioUnitario) - (b.subtotal ?? b.precioUnitario)
      )
      .slice(0, POR_MATERIAL);
    return { ...n, tengo, falta, opciones };
  });

  // Estimado: la primera opción comparable de cada material; lo que no tiene opción queda aparte
  const total = resultados.reduce((suma, r) => suma + (r.opciones.find((o) => o.subtotal !== null)?.subtotal ?? 0), 0);
  const sinPrecio = resultados.filter((r) => r.falta > 0 && !r.opciones.some((o) => o.subtotal !== null)).map((r) => r.nombre);
  return {
    materiales: resultados,
    totalEstimado: Math.round(total * 100) / 100,
    sinPrecio,
    conDistancia: usuarioId !== null,
    conInventario: inventario !== null,
  };
}
