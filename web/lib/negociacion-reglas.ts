// ==========================================================================
// NEGOCIAR EL PRECIO DE UNA COMPRA DIRECTA, sin base de datos (lib/negociacion.ts, la ventana de
// compra, el dashboard y pruebas/unidad/).
//
// Al pedir la compra, el comprador puede proponer otro precio por unidad (ronda 1). Mientras la
// solicitud siga Pendiente, responde siempre quien NO hizo la última propuesta:
//   aceptar       → el trato queda en proceso con ese precio
//   rechazar      → se borra la propuesta y vale el precio de la publicación
//   contraofertar → otro precio, y la otra parte vuelve a responder (hasta MAX_RONDAS en total)
// ==========================================================================
export const MAX_RONDAS = 3;
export type Accion = "aceptar" | "rechazar" | "contraofertar";
export const ACCIONES: Accion[] = ["aceptar", "rechazar", "contraofertar"];

const redondear = (n: number) => Math.round(n * 100) / 100;

// Un precio propuesto: mayor que 0 y menor que el precio de la publicación (si no, no hay nada que negociar)
export function leerPrecioPropuesto(valor: unknown, precioLista: number): { precio: number } | { error: string } {
  const n = Number(typeof valor === "string" ? valor.trim().replace(",", ".") : valor);
  if (valor === null || valor === undefined || valor === "" || !Number.isFinite(n) || n <= 0) {
    return { error: "Escribe un precio por unidad mayor que 0." };
  }
  const precio = redondear(n);
  if (precio >= precioLista) return { error: "El precio que propones debe ser menor que el de la publicación." };
  return { precio };
}

export type Negociacion = {
  estado: string; // estado del trato
  tipoOrigen: string;
  precioPropuesto: number | null;
  propuestoPor: number | null;
  rondas: number;
};

// Por qué esa persona no puede responder así (null = sí puede)
export function impedimentoPropuesta(n: Negociacion, accion: Accion, yo: number): string | null {
  if (n.tipoOrigen !== "Oferta" || n.estado !== "Pendiente") return "Solo se negocia el precio de una solicitud de compra que sigue pendiente.";
  if (n.precioPropuesto === null) return "No hay ninguna propuesta de precio esperando respuesta.";
  if (n.propuestoPor === yo) return "Esta propuesta es tuya: espera a que la otra parte responda.";
  if (accion === "contraofertar" && n.rondas >= MAX_RONDAS) {
    return `Ya van ${MAX_RONDAS} propuestas: solo puedes aceptar o rechazar esta.`;
  }
  return null;
}

// "C$ 80.00 c/u (ronda 2 de 3)"
export const textoRonda = (rondas: number) => `ronda ${rondas} de ${MAX_RONDAS}`;
