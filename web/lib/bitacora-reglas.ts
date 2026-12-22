// ==========================================================================
// BITÁCORA DE ADMINISTRACIÓN, sin base de datos (lib/bitacora.ts, la sección Bitácora del panel y
// pruebas/unidad/). Cada acción tiene un nombre fijo y un texto para el panel y el Excel.
// ==========================================================================
export const ACCIONES = {
  usuario_estado: "Cambió el estado de la cuenta",
  usuario_eliminar: "Eliminó la cuenta",
  usuario_correo: "Corrigió el correo",
  usuario_confirmar_correo: "Dio el correo por confirmado",
  usuario_quitar_dos_pasos: "Quitó la verificación en dos pasos",
  usuario_insignia: "Cambió la insignia de verificado",
  verificacion_revisar: "Revisó los documentos de verificación",
  verificacion_ver_foto: "Vio una foto de verificación",
  oferta_editar: "Editó una publicación",
  oferta_eliminar: "Retiró una publicación",
  categoria_crear: "Creó una categoría",
  denuncia_revisar: "Cerró una denuncia",
  error_resolver: "Marcó un error como resuelto",
  subastas_cerrar: "Cerró las subastas vencidas",
} as const;
export type Accion = keyof typeof ACCIONES;
export const OBJETIVOS = ["Usuario", "Oferta", "Categoria", "Denuncia", "Error", "Subastas"] as const;
export type Objetivo = (typeof OBJETIVOS)[number];

export const ANIOS_CONSERVACION = 2;
export const MAXIMO_EXCEL = 5000;

export const esAccion = (v: unknown): v is Accion => typeof v === "string" && Object.hasOwn(ACCIONES, v);
export const textoAccion = (a: string) => (esAccion(a) ? ACCIONES[a] : a);

// Filtros de GET /api/admin/bitacora: lo que no se entiende se ignora, salvo fechas o ids mal escritos
export type Filtros = { adminId: number | null; accion: Accion | null; usuarioId: number | null; desde: string | null; hasta: string | null };
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const entero = (v: string | null) => {
  if (v === null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : NaN;
};

export function leerFiltros(q: URLSearchParams): Filtros | { error: string } {
  const adminId = entero(q.get("admin"));
  const usuarioId = entero(q.get("usuario"));
  if (Number.isNaN(adminId) || Number.isNaN(usuarioId)) return { error: "El administrador y el usuario se filtran por su número (ID)." };
  const accion = q.get("accion") || null;
  if (accion !== null && !esAccion(accion)) return { error: "Esa acción no existe." };
  const desde = q.get("desde") || null;
  const hasta = q.get("hasta") || null;
  for (const f of [desde, hasta]) {
    if (f !== null && (!FECHA.test(f) || Number.isNaN(Date.parse(f)))) return { error: "Las fechas van como AAAA-MM-DD." };
  }
  if (desde && hasta && desde > hasta) return { error: "La fecha «desde» va antes que «hasta»." };
  return { adminId, accion, usuarioId, desde, hasta };
}

// Quita del detalle lo que nunca debe guardarse, por si una ruta lo pasa sin querer
const PROHIBIDAS = /contrasena|password|clave|token|secreto|codigo|documento|foto_?url|ruta_?(cedula|selfie|ruc)/i;
export function limpiarDetalle(detalle: Record<string, unknown>): Record<string, unknown> {
  const limpio: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(detalle)) {
    if (v === undefined || PROHIBIDAS.test(k)) continue;
    limpio[k] = v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) ? limpiarDetalle(v as Record<string, unknown>) : v;
  }
  return limpio;
}

// Para el panel y el Excel
const ETIQUETAS: Record<string, string> = {
  antes: "Antes",
  despues: "Después",
  motivo: "Motivo",
  dias: "Días",
  nombre: "Nombre",
  rol: "Rol",
  titulo: "Publicación",
  estado: "Decisión",
  tipo: "Tipo",
  nota: "Nota",
  resultado: "Resultado",
  ruta: "Ruta",
  cerradas: "Subastas cerradas",
  subastasCanceladas: "Subastas canceladas",
};
// {antes: "Activo", despues: "Suspendido"} → "Antes: Activo · Después: Suspendido"
export const textoDetalle = (d: Record<string, unknown>) =>
  Object.entries(d)
    .filter(([, v]) => v !== null && v !== "")
    .map(([k, v]) => `${ETIQUETAS[k] ?? k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join(" · ");
