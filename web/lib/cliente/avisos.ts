// ==========================================================================
// AVISOS PROPIOS, en lugar de alert(), confirm() y prompt() del navegador.
// Se llaman desde cualquier parte (no hace falta un componente) y los pinta
// componentes/Avisos.tsx, que está en el layout raíz.
//
//   avisar("Oferta eliminada.");                 mensaje breve que se va solo
//   avisar("No se pudo guardar.", true);         lo mismo, como error
//   avisarAlLlegar("Tu sesión expiró.", true);   sale en la página siguiente (navegación completa)
//   estampar("Completado");                      sello de tinta al centro;
//                                                solo se ve: va junto a un avisar(), que es lo que se lee
//   await informar({ titulo, texto });           ventana con un solo botón, para lo que hay que leer
//   if (!(await confirmar({ titulo, texto, aceptar: "Eliminar", peligro: true }))) return;
//   const motivo = await pedirTexto({ titulo, etiqueta });        null si cancela
//   const c = await pedirCalificacion("Curtiembre León");         null si cancela
//   const s = await pedirSuspension("Ana", { minimo, maximo, dias }); { motivo, dias } o null
//
// En los formularios el error va junto a su campo (lib/cliente/errores.tsx), no aquí.
// ==========================================================================
export type Aviso = { id: number; texto: string; error: boolean };
export type Respuesta = { texto: string; estrellas: number; opcion: string };
export type Ventana = {
  id: number;
  titulo: string;
  texto?: string;
  aceptar: string;
  cancelar: string | null; // null = un solo botón
  peligro?: boolean;
  campo?: { etiqueta: string; valor?: string; largo?: number; minimo?: number; unaLinea?: boolean; soloLectura?: boolean };
  lista?: { etiqueta: string; opciones: { valor: string; texto: string }[]; valor?: string };
  estrellas?: boolean;
  responder: (r: Respuesta | null) => void;
};
export type Sello = { id: number; texto: string };
type Estado = { avisos: Aviso[]; ventanas: Ventana[]; sello: Sello | null };

const MAXIMO_AVISOS = 3;
const CLAVE_PENDIENTE = "entrelazados-aviso";
const VACIO: Estado = { avisos: [], ventanas: [], sello: null };
const DURACION_SELLO = 1700;

let estado = VACIO;
let siguienteId = 1;
const oyentes = new Set<() => void>();

function cambiar(nuevo: Partial<Estado>) {
  estado = { ...estado, ...nuevo };
  oyentes.forEach((f) => f());
}

// Para useSyncExternalStore
export const suscribir = (f: () => void) => {
  oyentes.add(f);
  return () => void oyentes.delete(f);
};
export const leerEstado = () => estado;
export const leerEstadoServidor = () => VACIO;

// ------------------------------------------------------------------ MENSAJES BREVES
export function avisar(texto: string, error = false) {
  if (!texto) return;
  // Repetir el mismo no lo apila: vuelve a empezar su tiempo
  const otros = estado.avisos.filter((a) => a.texto !== texto);
  cambiar({ avisos: [...otros, { id: siguienteId++, texto, error }].slice(-MAXIMO_AVISOS) });
}
export const quitarAviso = (id: number) => cambiar({ avisos: estado.avisos.filter((a) => a.id !== id) });

// Tiempo para leerlo: 5 s como mínimo y más si es largo; los errores duran más
export const duracionAviso = (a: Pick<Aviso, "texto" | "error">) => Math.min(15000, Math.max(a.error ? 8000 : 5000, a.texto.length * 80));

// Sello al confirmar algo importante (trato completado, compra enviada, cotización elegida)
export function estampar(texto: string) {
  const sello = { id: siguienteId++, texto };
  cambiar({ sello });
  setTimeout(() => {
    if (estado.sello?.id === sello.id) cambiar({ sello: null });
  }, DURACION_SELLO);
}

export function avisarAlLlegar(texto: string, error = false) {
  try {
    sessionStorage.setItem(CLAVE_PENDIENTE, JSON.stringify({ texto, error }));
  } catch {
    /* almacenamiento bloqueado: se pierde el mensaje, no la acción */
  }
}
export function mostrarPendiente() {
  try {
    const guardado = sessionStorage.getItem(CLAVE_PENDIENTE);
    if (!guardado) return;
    sessionStorage.removeItem(CLAVE_PENDIENTE);
    const { texto, error } = JSON.parse(guardado) as { texto: string; error: boolean };
    avisar(String(texto), !!error);
  } catch {
    /* nada que mostrar */
  }
}

// ------------------------------------------------------------------ VENTANAS (de una en una)
function abrir(v: Omit<Ventana, "id" | "responder">): Promise<Respuesta | null> {
  return new Promise((resolver) => {
    const id = siguienteId++;
    const responder = (r: Respuesta | null) => {
      cambiar({ ventanas: estado.ventanas.filter((x) => x.id !== id) });
      resolver(r);
    };
    cambiar({ ventanas: [...estado.ventanas, { ...v, id, responder }] });
  });
}

export const informar = async (v: { titulo: string; texto: string; aceptar?: string }): Promise<void> =>
  void (await abrir({ aceptar: "Entendido", ...v, cancelar: null }));

export const confirmar = async (v: { titulo: string; texto?: string; aceptar: string; cancelar?: string; peligro?: boolean }) =>
  (await abrir({ cancelar: "Cancelar", ...v })) !== null;

export async function pedirTexto({
  etiqueta,
  valor,
  largo,
  minimo,
  unaLinea,
  ...v
}: {
  titulo: string;
  texto?: string;
  etiqueta: string;
  valor?: string;
  largo?: number;
  minimo?: number;
  unaLinea?: boolean;
  aceptar: string;
  cancelar?: string;
  peligro?: boolean;
}): Promise<string | null> {
  const r = await abrir({ cancelar: "Cancelar", ...v, campo: { etiqueta, valor, largo, minimo, unaLinea } });
  return r ? r.texto.trim() : null;
}

// Suspender una cuenta (panel de admin y denuncias): el motivo, que la persona verá, y los días
export async function pedirSuspension(
  nombre: string,
  opciones: { minimo: number; maximo: number; dias: readonly (number | null)[]; nota?: string }
) {
  const r = await abrir({
    titulo: `¿Suspender la cuenta de ${nombre}?`,
    texto: ["No podrá entrar al sitio. Verá el motivo al intentar entrar y le llegará por correo.", opciones.nota].filter(Boolean).join(" "),
    aceptar: "Suspender",
    cancelar: "Cancelar",
    peligro: true,
    campo: { etiqueta: "Motivo (lo verá la persona)", largo: opciones.maximo, minimo: opciones.minimo },
    lista: {
      etiqueta: "Duración",
      opciones: opciones.dias.map((d) => ({ valor: d ? String(d) : "", texto: !d ? "Hasta que la reactive" : d === 1 ? "1 día" : `${d} días` })),
    },
  });
  return r ? { motivo: r.texto.trim(), dias: r.opcion ? Number(r.opcion) : null } : null;
}

// Un texto para copiar a mano (si el navegador no dejó copiarlo solo)
export const mostrarTexto = async (titulo: string, etiqueta: string, valor: string): Promise<void> =>
  void (await abrir({ titulo, aceptar: "Cerrar", cancelar: null, campo: { etiqueta, valor, unaLinea: true, soloLectura: true } }));

export async function pedirCalificacion(nombre: string): Promise<{ puntuacion: number; comentario: string } | null> {
  const r = await abrir({
    titulo: `Califica a ${nombre}`,
    aceptar: "Enviar calificación",
    cancelar: "Cancelar",
    estrellas: true,
    campo: { etiqueta: "Comentario (opcional)", largo: 300 },
  });
  return r ? { puntuacion: r.estrellas, comentario: r.texto.trim() } : null;
}
