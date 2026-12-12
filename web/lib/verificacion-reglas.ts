// Reglas de la verificación con documentos (lib/verificacion.ts), sin base de datos: las usan
// el servidor, las páginas y las pruebas de unidad.

export type EstadoVerificacion = "sin-enviar" | "en-revision" | "verificado" | "rechazado";

// Días que se guardan las fotos después de aprobar o rechazar (el cron de cada hora las borra)
export const DIAS_CONSERVAR_DOCUMENTOS = 30;
export const LARGO_MOTIVO_RECHAZO = 300;

export const TEXTO_ESTADO: Record<EstadoVerificacion, string> = {
  "sin-enviar": "Sin enviar",
  "en-revision": "En revisión",
  verificado: "Verificado",
  rechazado: "Rechazado",
};

// estado_final 'Pendiente' es también el valor por defecto (nunca pidió nada) y el de una
// verificación que se quitó: solo con enviada_en puesta está esperando revisión.
export function estadoVerificacion(fila: { estado: string | null; enviadaEn: unknown } | null | undefined): EstadoVerificacion {
  if (!fila) return "sin-enviar";
  if (fila.estado === "Verificado") return "verificado";
  if (fila.estado === "Rechazado") return "rechazado";
  return fila.enviadaEn ? "en-revision" : "sin-enviar";
}

// Solo se envían documentos si no hay unos en revisión ni ya está verificado
export const puedeEnviar = (estado: EstadoVerificacion) => estado === "sin-enviar" || estado === "rechazado";

// El motivo de un rechazo es obligatorio: el proveedor lo lee para saber qué corregir.
// Devuelve el texto limpio o un mensaje de error.
export function leerMotivoRechazo(valor: unknown): { motivo: string } | { error: string } {
  const motivo = typeof valor === "string" ? valor.trim().replace(/\s+/g, " ") : "";
  if (motivo.length < 5) return { error: "Escribe el motivo del rechazo (al menos 5 letras): el proveedor lo verá." };
  if (motivo.length > LARGO_MOTIVO_RECHAZO) return { error: `El motivo puede tener como máximo ${LARGO_MOTIVO_RECHAZO} caracteres.` };
  return { motivo };
}

export const TIPOS_DOCUMENTO = ["identidad", "selfie"] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export const esTipoDocumento = (v: unknown): v is TipoDocumento => TIPOS_DOCUMENTO.includes(v as TipoDocumento);
