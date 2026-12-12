// ==========================================================================
// PRECIO POR VOLUMEN: hasta 3 escalones «desde N unidades, C$X cada una». Sin base de datos: las usan
// las rutas de publicaciones, la compra directa (lib/compras.ts), la ventana de compra y pruebas/unidad/.
// Se guardan en ofertas.escalones_precio (jsonb), ordenados por cantidad.
// ==========================================================================
import { CANTIDAD_MAXIMA, leerCantidad } from "./compras-reglas.ts";

export type Escalon = { desde: number; precio: number };
export const MAX_ESCALONES = 3;

const redondear = (n: number) => Math.round(n * 100) / 100;

// Lo que llega del formulario (texto JSON) o de la API (lista). undefined = no vino (al editar se deja
// como estaba); vacío = sin escalones. Cada escalón: desde más de 1 unidad, más barato que el precio base
// y que el escalón anterior, y con más unidades que él.
export function leerEscalones(valor: unknown, precioBase: number): { escalones: Escalon[] | undefined } | { error: string } {
  if (valor === undefined) return { escalones: undefined };
  let lista: unknown = valor;
  if (typeof lista === "string") {
    if (!lista.trim()) return { escalones: [] };
    try {
      lista = JSON.parse(lista);
    } catch {
      return { error: "Los precios por cantidad no son válidos." };
    }
  }
  if (lista === null) return { escalones: [] };
  if (!Array.isArray(lista)) return { error: "Los precios por cantidad no son válidos." };
  if (lista.length > MAX_ESCALONES) return { error: `Puedes poner como máximo ${MAX_ESCALONES} precios por cantidad.` };
  const escalones: Escalon[] = [];
  for (const e of lista) {
    const fila = (e ?? {}) as Record<string, unknown>;
    const desde = leerCantidad(fila.desde);
    const precio = Number(typeof fila.precio === "string" ? fila.precio.replace(",", ".") : fila.precio);
    if (!desde || desde <= 1 || desde > CANTIDAD_MAXIMA) {
      return { error: "Cada precio por cantidad debe empezar en más de 1 unidad (con 2 decimales como máximo)." };
    }
    if (!(precio > 0)) return { error: "Escribe el precio de cada cantidad, mayor que 0." };
    escalones.push({ desde, precio: redondear(precio) });
  }
  escalones.sort((a, b) => a.desde - b.desde);
  for (let i = 0; i < escalones.length; i++) {
    const anterior = i === 0 ? null : escalones[i - 1];
    if (anterior && anterior.desde === escalones[i].desde) return { error: "No repitas la misma cantidad en dos precios." };
    if (escalones[i].precio >= (anterior ? anterior.precio : precioBase)) {
      return {
        error: anterior
          ? "Cada precio por cantidad debe ser más barato que el de una cantidad menor."
          : "Los precios por cantidad deben ser más baratos que el precio normal.",
      };
    }
  }
  return { escalones };
}

// Lo que viene de la base de datos (jsonb): una lista limpia y ordenada, o vacía
export function escalonesGuardados(valor: unknown): Escalon[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((e) => ({ desde: Number(e?.desde), precio: Number(e?.precio) }))
    .filter((e) => e.desde > 0 && e.precio > 0)
    .sort((a, b) => a.desde - b.desde);
}

// El precio por unidad que corresponde a una cantidad: el del escalón más alto que alcanza, o el normal
export function precioPorCantidad(precioBase: number, escalones: Escalon[], cantidad: number): { precio: number; escalon: Escalon | null } {
  let escalon: Escalon | null = null;
  for (const e of escalones) if (cantidad >= e.desde) escalon = e;
  return { precio: escalon ? escalon.precio : precioBase, escalon };
}

// "Desde 50: C$ 400.00"
export const textoEscalon = (e: Escalon) =>
  `Desde ${e.desde.toLocaleString("es-NI", { maximumFractionDigits: 2 })}: C$ ${e.precio.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
