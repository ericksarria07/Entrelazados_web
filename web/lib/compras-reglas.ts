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

// En centavos enteros, para no arrastrar errores de decimales (0.1 + 0.2)
export const totalCompra = (precio: number, cantidad: number) =>
  Math.round((Math.round(precio * 100) * Math.round(cantidad * 100)) / 100) / 100;

// "3 (por par)", "2.5 (pie²)"
export const textoCantidad = (cantidad: number, unidad: string | null) =>
  `${cantidad.toLocaleString("es-NI", { maximumFractionDigits: 2 })}${unidad ? ` (${unidad})` : ""}`;
