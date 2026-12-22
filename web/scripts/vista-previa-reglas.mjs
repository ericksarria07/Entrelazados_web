// ==========================================================================
// ¿SE PUEDE VACIAR ESTA BASE? (vistas previas, lo usa scripts/migrar-en-build.mjs)
//
// La integración Neon ↔ Vercel crea la rama de cada vista previa como copia de la de producción.
// Antes de publicarla se vacía y se llena con datos inventados. Vaciar la base equivocada sería
// grave, así que hay que pasar TODAS estas revisiones; ante cualquier duda, no se borra nada:
//   1. El build es de Vercel y es una vista previa.
//   2. La propia base dice en qué proyecto y rama de Neon está (neon.project_id, neon.branch_id).
//   3. Es el proyecto de EntreLazados y la rama no es production ni pruebas.
//   4. DATABASE_URL (la que usa la app) y DATABASE_URL_UNPOOLED (la que se vacía) son la misma rama.
// Los IDs no son secretos: sin una llave de Neon no dan acceso a nada.
// ==========================================================================
export const PROYECTO = "icy-shadow-41455214";
export const RAMAS_INTOCABLES = ["br-tiny-dream-bds8jmb9", "br-twilight-sea-bd7flsrt"]; // production, pruebas

const RAMA = /^br-[a-z0-9-]+$/;

// directa y app: { proyecto, rama } como los dice cada conexión. Devuelve el motivo para no
// vaciarla, o null si se puede.
export function motivoParaNoVaciar({ vercel, entorno, directa, app }) {
  if (vercel !== "1" || entorno !== "preview") return "no es el build de una vista previa de Vercel";
  for (const base of [directa, app]) {
    if (!base?.proyecto || !base?.rama || !RAMA.test(base.rama)) return "la base no dice en qué rama de Neon está";
    if (base.proyecto !== PROYECTO) return "la base es de otro proyecto de Neon";
    if (RAMAS_INTOCABLES.includes(base.rama)) return "la base es la de producción o la de pruebas";
  }
  if (directa.rama !== app.rama) return "DATABASE_URL y DATABASE_URL_UNPOOLED son de ramas distintas";
  return null;
}
