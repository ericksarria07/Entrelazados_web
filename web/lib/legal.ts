// ==========================================================================
// TÉRMINOS, PRIVACIDAD Y CUENTAS ELIMINADAS: lo que comparten páginas y servidor.
// Al cambiar el texto de /terminos o /privacidad, cambia también VERSION_LEGAL: es la
// fecha que muestran las páginas y la que se guarda al aceptar. Cambiarla hace que el sitio le pida
// aceptar otra vez a TODAS las cuentas: los términos prometen avisar antes.
// ==========================================================================
export const VERSION_LEGAL = "2026-12-09";

// Quién responde por el sitio (la Ley 787, art. 7, pide identidad y domicilio). Sale de
// variables para no dejarlo en el repositorio; se lee al compilar: si cambia, hay que volver
// a desplegar. Solo en el servidor.
export const responsable = () => ({
  nombre: (process.env.RESPONSABLE_NOMBRE ?? "").trim() || null,
  domicilio: (process.env.RESPONSABLE_DOMICILIO ?? "").trim() || null,
  correo: (process.env.RESPONSABLE_CORREO ?? "").trim() || null,
});

// Lo que queda en lugar de los datos de una cuenta eliminada. ".invalid" nunca es un dominio real
export const NOMBRE_ELIMINADA = "Cuenta eliminada";
const DOMINIO_ELIMINADA = "@eliminada.invalid";
export const correoEliminado = (usuarioId: number) => `cuenta-${usuarioId}${DOMINIO_ELIMINADA}`;
export const esCorreoEliminado = (correo: string) => correo.endsWith(DOMINIO_ELIMINADA);
