// Inventario del taller: reglas puras (sin base de datos), probadas en pruebas/unidad/inventario.test.ts.
// Los materiales y sus unidades son los de la calculadora (lib/calculadora-reglas.ts).
import { type ClaveMaterial, factorDeUnidad, MATERIALES } from "./calculadora-reglas.ts";

export const MOTIVOS = ["Compra", "Fabricado", "Ajuste"] as const;
export type Motivo = (typeof MOTIVOS)[number];
export const MAX_INVENTARIO = 1_000_000;

export const esMaterial = (v: unknown): v is ClaveMaterial => typeof v === "string" && Object.hasOwn(MATERIALES, v);

// A qué material de la calculadora corresponde una categoría del mercado (null si a ninguno)
export function materialDeCategoria(nombreCategoria: string | null | undefined): ClaveMaterial | null {
  if (!nombreCategoria) return null;
  for (const [clave, m] of Object.entries(MATERIALES) as [ClaveMaterial, (typeof MATERIALES)[ClaveMaterial]][]) {
    if (m.categoria.test(nombreCategoria)) return clave;
  }
  return null;
}

// Una cantidad comprada (en la unidad de la publicación) pasada a la unidad del material.
// null si no se pueden comparar (p. ej. hilo «por carrete»): esa compra no se suma sola.
export function aUnidadDeMaterial(cantidad: number, unidadCompra: unknown, material: ClaveMaterial): number | null {
  if (!Number.isFinite(cantidad) || cantidad <= 0) return null;
  const factor = factorDeUnidad(MATERIALES[material].unidad, unidadCompra);
  if (factor === null) return null;
  return Math.round((cantidad / factor) * 100) / 100;
}

// Lo que falta comprar: lo que se necesita menos lo que ya hay (nunca negativo)
export const faltante = (necesita: number, tiene: number) => Math.max(0, Math.round((necesita - Math.max(0, tiene)) * 100) / 100);

export const bajoMinimo = (cantidad: number, minimo: number | null) => minimo !== null && cantidad < minimo;

// Cantidad o mínimo que escribe el taller: número de 0 a MAX_INVENTARIO con 2 decimales; "" o null
// en el mínimo lo quita. undefined = no se cambia.
export function leerCantidad(valor: unknown, { permiteVacio = false } = {}): { valor: number | null | undefined } | { error: string } {
  if (valor === undefined) return { valor: undefined };
  if (permiteVacio && (valor === null || valor === "")) return { valor: null };
  const n = typeof valor === "string" ? Number(valor.replace(",", ".")) : Number(valor);
  if (typeof valor === "boolean" || valor === null || valor === "" || !Number.isFinite(n) || n < 0 || n > MAX_INVENTARIO)
    return { error: `Escribí un número de 0 a ${MAX_INVENTARIO.toLocaleString("es-NI")}.` };
  return { valor: Math.round(n * 100) / 100 };
}
