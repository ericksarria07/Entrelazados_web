// Recordatorio de reposición: reglas puras (sin base de datos), probadas en pruebas/unidad/reposicion.test.ts.
// «Costumbre»: si un taller compra un material cada cierto tiempo, se le avisa cuando ya pasó ese tiempo.
const DIA = 24 * 60 * 60 * 1000;
export const INTERVALO_MINIMO_DIAS = 7;
export const MESES_DE_HISTORIA = 12;

// Días promedio entre compras (de la más vieja a la más nueva). Hacen falta 2 compras o más, y el
// intervalo nunca es menor que INTERVALO_MINIMO_DIAS (dos compras el mismo día no son una costumbre).
export function intervaloDeCompra(fechas: (string | number | Date)[]): number | null {
  const ts = fechas.map((f) => new Date(f).getTime()).filter(Number.isFinite).sort((a, b) => a - b);
  if (ts.length < 2) return null;
  const dias = (ts[ts.length - 1] - ts[0]) / DIA / (ts.length - 1);
  return Math.max(INTERVALO_MINIMO_DIAS, Math.round(dias));
}

// Ya pasó el intervalo desde la última compra
export const tocaReponer = ({ ultima, intervalo, ahora = Date.now() }: { ultima: string | number | Date; intervalo: number; ahora?: number }) =>
  ahora - new Date(ultima).getTime() >= intervalo * DIA;

// No repetir el aviso del mismo material antes de max(intervalo, 7 días)
export function puedeAvisarOtraVez(avisadoEn: string | number | Date | null, intervalo: number | null, ahora = Date.now()) {
  if (avisadoEn === null) return true;
  const espera = Math.max(INTERVALO_MINIMO_DIAS, intervalo ?? 0) * DIA;
  return ahora - new Date(avisadoEn).getTime() >= espera;
}

const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export function textoMinimo(nombre: string, unidad: string, cantidad: number, minimo: number) {
  return {
    titulo: `Te quedan ${numero(cantidad)} ${unidad} de ${nombre.toLowerCase()}`.slice(0, 120),
    mensaje: `Tu mínimo es ${numero(minimo)} ${unidad}. ¿Pedimos más?`,
  };
}

export function textoCostumbre(nombre: string, intervalo: number) {
  return {
    titulo: `¿Te toca pedir ${nombre.toLowerCase()}?`.slice(0, 120),
    mensaje: `Solés pedir ${nombre.toLowerCase()} cada ${intervalo} días más o menos, y ya pasó ese tiempo desde tu última compra.`,
  };
}
