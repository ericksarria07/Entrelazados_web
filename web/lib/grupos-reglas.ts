// Compra en grupo: reglas puras (sin base de datos), probadas en pruebas/unidad/grupos.test.ts.
// La lógica con la base está en lib/grupos.ts.
import { leerCantidad } from "./compras-reglas.ts";
import type { Escalon } from "./volumen-reglas.ts";

export const DIAS_GRUPO = { minimo: 3, maximo: 14, porDefecto: 7 } as const;
export const RADIO_GRUPO = { minimo: 10, maximo: 100, porDefecto: 30 } as const;
export const MAX_AVISADOS_GRUPO = 50;

// Cada taller pone como mucho el 70 % de la meta: así nadie la completa solo y siempre hacen falta dos
export const PARTE_MAXIMA = 70;
export const maximoPorTaller = (meta: number) => Math.floor(meta * PARTE_MAXIMA) / 100;
export const textoMaximoPorTaller = (meta: number) =>
  `En esta compra en grupo cada taller puede pedir como máximo ${maximoPorTaller(meta)} (el ${PARTE_MAXIMA} % de la meta).`;

export type NuevoGrupo = { meta: number; precio: number; cantidad: number; dias: number; radioKm: number };

const entero = (v: unknown, porDefecto: number) => (v === undefined || v === null || v === "" ? porDefecto : Number(v));

// Lo que manda quien abre el grupo: a qué escalón apunta (su «desde»), su propia cantidad, el plazo y el radio
export function leerNuevoGrupo(body: Record<string, unknown>, escalones: Escalon[]): NuevoGrupo | { error: string; campo: string } {
  if (!escalones.length) return { error: "Esta publicación no tiene precio por cantidad: no se puede comprar en grupo.", campo: "escalon" };
  const desde = Number(body.escalon);
  const escalon = escalones.find((e) => e.desde === desde) ?? (body.escalon === undefined ? escalones[escalones.length - 1] : null);
  if (!escalon) return { error: "Elegí uno de los precios por cantidad de la publicación.", campo: "escalon" };
  const cantidad = leerCantidad(body.cantidad);
  if (!cantidad) return { error: "Escribí cuánto querés comprar vos, mayor que 0 y con 2 decimales como máximo.", campo: "cantidad" };
  if (cantidad >= escalon.desde)
    return { error: `Con ${cantidad} ya llegás solo al precio por cantidad: comprá directo, sin grupo.`, campo: "cantidad" };
  if (cantidad > maximoPorTaller(escalon.desde)) return { error: textoMaximoPorTaller(escalon.desde), campo: "cantidad" };
  const dias = entero(body.dias, DIAS_GRUPO.porDefecto);
  if (!Number.isInteger(dias) || dias < DIAS_GRUPO.minimo || dias > DIAS_GRUPO.maximo)
    return { error: `Elegí de ${DIAS_GRUPO.minimo} a ${DIAS_GRUPO.maximo} días para juntar al grupo.`, campo: "dias" };
  const radioKm = entero(body.radioKm, RADIO_GRUPO.porDefecto);
  if (!Number.isInteger(radioKm) || radioKm < RADIO_GRUPO.minimo || radioKm > RADIO_GRUPO.maximo)
    return { error: `El radio tiene que ser de ${RADIO_GRUPO.minimo} a ${RADIO_GRUPO.maximo} km.`, campo: "radioKm" };
  return { meta: escalon.desde, precio: escalon.precio, cantidad, dias, radioKm };
}

// Cuánto lleva el grupo y cuánto le falta para la meta
export function avance(lleva: number, meta: number) {
  const redondo = (n: number) => Math.round(n * 100) / 100;
  return {
    lleva: redondo(lleva),
    falta: redondo(Math.max(0, meta - lleva)),
    porcentaje: Math.min(100, Math.round((lleva / meta) * 100)),
    logrado: lleva >= meta,
  };
}

// La suma de todos no puede pasar de lo que el proveedor tiene disponible (null = sin límite)
export const cabeEnDisponible = (lleva: number, disponible: number | null) => disponible === null || lleva <= disponible;

// «cierra en 2 d 5 h», «cierra en 3 h», «cierra en minutos»
export function textoCierre(venceEn: Date | string, ahora = Date.now()) {
  const ms = new Date(venceEn).getTime() - ahora;
  if (ms <= 0) return "cerrando";
  const horas = Math.floor(ms / 3_600_000);
  if (horas >= 24) return `cierra en ${Math.floor(horas / 24)} d ${horas % 24} h`;
  return horas > 0 ? `cierra en ${horas} h` : "cierra en minutos";
}
