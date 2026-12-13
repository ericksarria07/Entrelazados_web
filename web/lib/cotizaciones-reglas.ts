// ==========================================================================
// PEDIDOS DE COTIZACIÓN, sin base de datos (lib/cotizaciones.ts, la pestaña Pedidos y pruebas/unidad/).
// Un emprendedor pide un material (cantidad, unidad, precio máximo opcional y de 1 a 30 días para
// recibir precios); cada proveedor manda una cotización por unidad, que puede cambiar mientras el
// pedido siga abierto.
// ==========================================================================
import { leerCantidad } from "./compras-reglas.ts";
import { PRECIO_MAXIMO } from "./ofertas-reglas.ts";
import { enteroPositivo } from "./utilidades.ts";

export const DIAS_PEDIDO = { minimo: 1, maximo: 30, porDefecto: 7 };
export const LARGO_TITULO = 120;
export const LARGO_DESCRIPCION_PEDIDO = 1000;
export const LARGO_NOTA = 300;
export const ESTADOS_PEDIDO = ["Abierto", "Cerrado", "Cancelado", "Elegido"] as const;

export type DatosPedido = {
  titulo: string;
  descripcion: string | null;
  categoriaId: number;
  cantidad: number;
  unidad: string;
  precioMaximo: number | null;
  dias: number;
};

type Error = { error: string; campo: string };
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const vacio = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const precio = (v: unknown) => Math.round(Number(typeof v === "string" ? v.trim().replace(",", ".") : v) * 100) / 100;

export function validarPedido(body: Record<string, unknown>): DatosPedido | Error {
  const titulo = texto(body.titulo);
  if (!titulo) return { error: "Escribe qué material necesitas.", campo: "titulo" };
  if (titulo.length > LARGO_TITULO) return { error: `El título puede tener como máximo ${LARGO_TITULO} caracteres.`, campo: "titulo" };
  const categoriaId = enteroPositivo(body.categoriaId);
  if (!categoriaId) return { error: "Elige la categoría.", campo: "categoriaId" };
  const cantidad = leerCantidad(body.cantidad);
  if (!cantidad) return { error: "Escribe una cantidad mayor que 0, con 2 decimales como máximo.", campo: "cantidad" };
  const unidad = texto(body.unidad);
  if (!unidad) return { error: "Escribe la unidad (por ejemplo: pie², metro, par).", campo: "unidad" };
  if (unidad.length > 30) return { error: "La unidad puede tener como máximo 30 caracteres.", campo: "unidad" };
  let precioMaximo: number | null = null;
  if (!vacio(body.precioMaximo)) {
    precioMaximo = precio(body.precioMaximo);
    if (!(precioMaximo > 0) || precioMaximo > PRECIO_MAXIMO) return { error: "El precio máximo debe ser mayor que 0 o quedar vacío.", campo: "precioMaximo" };
  }
  const dias = vacio(body.dias) ? DIAS_PEDIDO.porDefecto : Number(body.dias);
  if (!Number.isInteger(dias) || dias < DIAS_PEDIDO.minimo || dias > DIAS_PEDIDO.maximo) {
    return { error: `Elige de ${DIAS_PEDIDO.minimo} a ${DIAS_PEDIDO.maximo} días para recibir cotizaciones.`, campo: "dias" };
  }
  const descripcion = texto(body.descripcion);
  if (descripcion.length > LARGO_DESCRIPCION_PEDIDO) {
    return { error: `La descripción puede tener como máximo ${LARGO_DESCRIPCION_PEDIDO} caracteres.`, campo: "descripcion" };
  }
  return { titulo, descripcion: descripcion || null, categoriaId, cantidad, unidad, precioMaximo, dias };
}

// La cotización de un proveedor: precio por unidad (no más que el máximo del pedido, si lo puso) y una nota opcional
export function validarCotizacion(body: Record<string, unknown>, precioMaximo: number | null): { precio: number; nota: string | null } | Error {
  if (vacio(body.precio)) return { error: "Escribe tu precio por unidad.", campo: "precio" };
  const p = precio(body.precio);
  if (!(p > 0) || p > PRECIO_MAXIMO) return { error: "El precio debe ser un número mayor que 0.", campo: "precio" };
  if (precioMaximo !== null && p > precioMaximo) {
    return { error: `Quien pide paga como máximo C$ ${precioMaximo.toFixed(2)} por unidad.`, campo: "precio" };
  }
  const nota = texto(body.nota);
  if (nota.length > LARGO_NOTA) return { error: `La nota puede tener como máximo ${LARGO_NOTA} caracteres.`, campo: "nota" };
  return { precio: p, nota: nota || null };
}

// ¿Puede quien pidió elegir una cotización? Abierto o ya vencido (el plazo es para recibir precios,
// no para elegir). null = sí puede
export function impedimentoEleccion(estado: string): string | null {
  if (estado === "Cancelado") return "Cancelaste este pedido: ya no se puede elegir una cotización.";
  if (estado === "Elegido") return "Ya elegiste una cotización para este pedido.";
  return estado === "Abierto" || estado === "Cerrado" ? null : "Este pedido no admite elegir una cotización.";
}

// ¿Se puede cotizar todavía? (abierto y sin vencer)
export const aceptaCotizaciones = (p: { estado: string; fechaLimite: Date | string }, ahora = new Date()) =>
  p.estado === "Abierto" && new Date(p.fechaLimite).getTime() > ahora.getTime();

export const fechaLimite = (dias: number, desde = new Date()) => new Date(desde.getTime() + dias * 24 * 60 * 60 * 1000);
