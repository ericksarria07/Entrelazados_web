// Reglas para manejar una subasta después de crearla (sin base de datos: las usan las rutas, las
// páginas y las pruebas de unidad). Ver app/api/subastas/[id]/route.ts y app/api/pujas/route.ts.
import { DIAS_SUBASTA, PRECIO_MAXIMO } from "./ofertas-reglas.ts";

// ALARGAR AL FINAL: una puja que llega cuando faltan menos de VENTANA_MINUTOS hace que la subasta
// cierre VENTANA_MINUTOS después de esa puja, como mucho MAX_EXTENSIONES veces (1 hora más en total).
// Así nadie gana pujando en el último segundo sin que los demás puedan responder.
export const VENTANA_MINUTOS = 5;
export const MAX_EXTENSIONES = 12;

// Margen para cambiar el cierre: no se puede dejar que cierre en menos de 1 hora
const MARGEN_MINIMO_MS = 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

// Precio mínimo opcional: vacío o null = sin mínimo. Debe ser mayor que el precio base
// (si fuera igual o menor, la primera puja ya lo alcanzaría).
export function leerPrecioMinimo(valor: unknown, precioBase: number): { precioMinimo: number | null } | { error: string } {
  if (valor === undefined || valor === null || valor === "") return { precioMinimo: null };
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return { error: "El precio mínimo debe ser un número mayor que 0." };
  if (n > PRECIO_MAXIMO) return { error: "El precio mínimo es demasiado alto." };
  if (n <= precioBase) return { error: "El precio mínimo debe ser mayor que el precio base (o déjalo vacío)." };
  return { precioMinimo: Math.round(n * 100) / 100 };
}

// Nueva duración en días contados desde que abrió (los mismos límites que al crearla). El cierre
// nuevo debe quedar al menos 1 hora en el futuro. Devuelve la fecha de cierre o un error.
export function nuevaFechaFin(dias: unknown, fechaInicio: Date, ahora = new Date()): { fechaFin: Date } | { error: string } {
  const n = Number(dias);
  if (!Number.isInteger(n) || n < DIAS_SUBASTA.minimo || n > DIAS_SUBASTA.maximo) {
    return { error: `La subasta debe durar de ${DIAS_SUBASTA.minimo} a ${DIAS_SUBASTA.maximo} días desde que abrió.` };
  }
  const fechaFin = new Date(fechaInicio.getTime() + n * DIA_MS);
  if (fechaFin.getTime() - ahora.getTime() < MARGEN_MINIMO_MS) {
    return { error: "Con esa duración cerraría en menos de 1 hora. Elige más días." };
  }
  return { fechaFin };
}

// Días que lleva configurada (para mostrar el valor actual en el formulario)
export const diasDeDuracion = (fechaInicio: Date | string, fechaFin: Date | string) =>
  Math.max(1, Math.round((new Date(fechaFin).getTime() - new Date(fechaInicio).getTime()) / DIA_MS));

// ¿Esta puja alarga la subasta? (la misma regla que aplica el UPDATE de app/api/pujas/route.ts)
export function alargaAlPujar(fechaFin: Date, extensiones: number, ahora = new Date()): Date | null {
  const falta = fechaFin.getTime() - ahora.getTime();
  if (falta <= 0 || falta >= VENTANA_MINUTOS * 60 * 1000 || extensiones >= MAX_EXTENSIONES) return null;
  return new Date(ahora.getTime() + VENTANA_MINUTOS * 60 * 1000);
}
