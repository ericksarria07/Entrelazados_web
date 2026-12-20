// ==========================================================================
// SUSPENDER UNA CUENTA CON MOTIVO, sin base de datos (lib/suspension.ts, el panel de admin y
// pruebas/unidad/). El administrador escribe el motivo (lo verá la persona) y, si quiere, de 1 a
// 90 días; sin días, la suspensión dura hasta que la reactive.
// ==========================================================================
export const LARGO_MOTIVO = { minimo: 10, maximo: 300 };
export const DIAS_SUSPENSION = { minimo: 1, maximo: 90 };
// Las opciones de la lista del panel (null = sin fecha de fin)
export const OPCIONES_DIAS = [null, 1, 3, 7, 15, 30, 90] as const;

export type DatosSuspension = { motivo: string; dias: number | null };

export function validarSuspension(body: Record<string, unknown>): DatosSuspension | { error: string } {
  const motivo = typeof body.motivo === "string" ? body.motivo.trim().replace(/\s+/g, " ") : "";
  if (motivo.length < LARGO_MOTIVO.minimo) {
    return { error: `Escribí el motivo de la suspensión (al menos ${LARGO_MOTIVO.minimo} caracteres): la persona lo verá al entrar.` };
  }
  if (motivo.length > LARGO_MOTIVO.maximo) return { error: `El motivo puede tener como máximo ${LARGO_MOTIVO.maximo} caracteres.` };
  const crudo = body.dias;
  if (crudo === undefined || crudo === null || crudo === "") return { motivo, dias: null };
  const dias = Number(crudo);
  if (!Number.isInteger(dias) || dias < DIAS_SUSPENSION.minimo || dias > DIAS_SUSPENSION.maximo) {
    return { error: `Los días de suspensión van de ${DIAS_SUSPENSION.minimo} a ${DIAS_SUSPENSION.maximo}, o se dejan vacíos para una suspensión sin fecha de fin.` };
  }
  return { motivo, dias };
}

export const finSuspension = (dias: number | null, desde = new Date()) => (dias ? new Date(desde.getTime() + dias * 86_400_000) : null);

// ¿Sigue vigente? Una temporal vencida ya no cuenta, aunque la corrida de cada hora no la haya levantado
export const suspensionVigente = (hasta: Date | string | null | undefined, ahora = new Date()) => !hasta || new Date(hasta).getTime() > ahora.getTime();

// Fecha y hora en Nicaragua, p. ej. «20 de diciembre de 2026 a las 3:15 p. m.»
export const fechaSuspension = (fecha: Date | string) =>
  new Date(fecha).toLocaleString("es-NI", { timeZone: "America/Managua", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });

// Lo que responde el login (y la API) a una cuenta suspendida
export function textoSuspension(motivo: string | null | undefined, hasta: Date | string | null | undefined) {
  const porque = motivo ? `Tu cuenta está suspendida: ${motivo.replace(/[.\s]+$/, "")}.` : "Tu cuenta ha sido suspendida por el administrador.";
  const fin = hasta ? `La suspensión termina el ${fechaSuspension(hasta)} (hora de Nicaragua).` : "La suspensión no tiene fecha de fin.";
  return `${porque} ${fin}`;
}
