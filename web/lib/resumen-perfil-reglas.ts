// Reglas puras del resumen de cada perfil en el dashboard (se prueban sin base de datos:
// pruebas/unidad/resumen-perfil.test.ts). Las consultas están en lib/resumen-perfil.ts.

export type MesMontos = { mes: string; completado: number; enProceso: number };

// Monto promedio por trato completado (0 si todavía no hay ninguno), a dos decimales
export function ticketPromedio(montoCompletado: number, tratosCompletados: number) {
  if (!(tratosCompletados > 0) || !Number.isFinite(montoCompletado)) return 0;
  return Math.round((montoCompletado / tratosCompletados) * 100) / 100;
}

// Serie mes a mes con todos los meses del periodo: los que no tuvieron tratos van en 0
export function serieMontos(filas: { mes: unknown; completado: unknown; enProceso: unknown }[], claves: string[]): MesMontos[] {
  const porMes = new Map(filas.map((f) => [String(f.mes), f]));
  return claves.map((mes) => {
    const f = porMes.get(mes);
    return { mes, completado: Number(f?.completado) || 0, enProceso: Number(f?.enProceso) || 0 };
  });
}
