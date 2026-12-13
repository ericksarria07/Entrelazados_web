// ==========================================================================
// MÁQUINA DE ESTADOS DE LOS TRATOS, sin base de datos (la prueban pruebas/unidad/).
//   Pendiente ──► EnProceso ──► Completado
//       │             │
//       └─────────────┴──► Cancelado
// En una compra directa (origen 'Oferta'), Pendiente es una solicitud: solo el proveedor la
// acepta (EnProceso) y no se puede completar sin aceptarla. Así nadie cierra un trato, ni
// califica, por una solicitud que la otra parte nunca aceptó.
// lib/tratos.ts la re-exporta.
// ==========================================================================
import { nombreLote } from "./lotes.ts";

export type Estado = "EnProceso" | "Completado" | "Cancelado";

// A cada estado nuevo solo se puede llegar desde estos estados
export const ESTADOS_ORIGEN: Record<Estado, string[]> = {
  EnProceso: ["Pendiente"],
  Completado: ["Pendiente", "EnProceso"],
  Cancelado: ["Pendiente", "EnProceso"],
};

// Por qué una parte no puede hacer ese cambio en una compra directa (null = sí puede).
// Las reglas de ESTADOS_ORIGEN se revisan aparte y valen para todos los tratos.
export function impedimentoCompra(actual: string, nuevo: Estado, soyProveedor: boolean): string | null {
  if (actual !== "Pendiente" || nuevo === "Cancelado") return null;
  if (!soyProveedor) return "El proveedor todavía no acepta tu solicitud de compra.";
  return nuevo === "Completado" ? "Acepta primero la solicitud de compra." : null;
}

// "Subasta ganada: Lote Subasta: Cuero café", "Compra directa: Cuero café" o "Cotización: Cuero café" → "Cuero café"
export const loteDelTrato = (descripcion: unknown) =>
  nombreLote(String(descripcion || "").replace(/^(Subasta ganada|Compra directa|Cotización):\s*/i, ""));
