// ==========================================================================
// REGLAS DE UNA COMPRA DIRECTA, sin base de datos: las usan el servidor (lib/compras.ts),
// la ventana del Mercado (para mostrar el total) y pruebas/unidad/.
// ==========================================================================
export const CANTIDAD_MAXIMA = 100000;

// Cantidad pedida: mayor que 0 y con 2 decimales como mucho (hay materiales por pie² o por litro).
// Acepta la coma decimal. null si no es válida.
export function leerCantidad(valor: unknown): number | null {
  const texto = typeof valor === "number" ? String(valor) : typeof valor === "string" ? valor.trim().replace(",", ".") : "";
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texto)) return null;
  const n = Number(texto);
  return n > 0 && n <= CANTIDAD_MAXIMA ? n : null;
}

// Cantidad disponible al publicar o editar: vacía = sin indicar (null), o de 0 a CANTIDAD_MAXIMA con
// 2 decimales como mucho. undefined si no vino el campo (al editar se deja como estaba).
export function leerDisponible(valor: unknown): { disponible: number | null | undefined } | { error: string } {
  if (valor === undefined) return { disponible: undefined };
  const texto = typeof valor === "number" ? String(valor) : typeof valor === "string" ? valor.trim().replace(",", ".") : "";
  if (texto === "") return { disponible: null };
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(texto) || Number(texto) > CANTIDAD_MAXIMA) {
    return { error: `La cantidad disponible debe ser un número de 0 a ${CANTIDAD_MAXIMA.toLocaleString("es-NI")}, con 2 decimales como máximo.` };
  }
  return { disponible: Number(texto) };
}

// Una publicación está agotada si el proveedor la marcó o si ya no le queda nada
export const estaAgotada = (o: { agotada?: boolean | null; disponible?: number | null }) => !!o.agotada || o.disponible === 0;

// Lo que reciben las pantallas: numeric llega como texto desde Postgres
export function disponibilidad(fila: { CantidadDisponible: unknown; Agotada: unknown }) {
  const disponible = fila.CantidadDisponible === null || fila.CantidadDisponible === undefined ? null : Number(fila.CantidadDisponible);
  return { CantidadDisponible: disponible, Agotada: estaAgotada({ agotada: fila.Agotada === true, disponible }) };
}

// En centavos enteros, para no arrastrar errores de decimales (0.1 + 0.2)
export const totalCompra = (precio: number, cantidad: number) =>
  Math.round((Math.round(precio * 100) * Math.round(cantidad * 100)) / 100) / 100;

// "3 (por par)", "2.5 (pie²)"
export const textoCantidad = (cantidad: number, unidad: string | null) =>
  `${cantidad.toLocaleString("es-NI", { maximumFractionDigits: 2 })}${unidad ? ` (${unidad})` : ""}`;
