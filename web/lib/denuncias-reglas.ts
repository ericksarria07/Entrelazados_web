// Lo que comparten la ventana de denunciar, el panel y el servidor
export const MOTIVOS = {
  Estafa: "Estafa o engaño",
  Material: "Material falso, robado o prohibido",
  Acoso: "Insultos, amenazas o acoso",
  Publicidad: "Publicidad que no pedí",
  Otro: "Otro motivo",
} as const;
export type Motivo = keyof typeof MOTIVOS;
export const esMotivo = (m: unknown): m is Motivo => typeof m === "string" && Object.hasOwn(MOTIVOS, m);

export const LARGO_DETALLE = 1000;
export const LARGO_NOTA = 500;
export const MENSAJES_DENUNCIADOS = 30;

export type TipoDenuncia = "Publicacion" | "Persona" | "Conversacion";
// Cómo era lo denunciado. En la conversación, "suyo" = lo escribió la persona denunciada
export type CopiaDenuncia =
  | { titulo: string; descripcion: string | null; precio: string; unidad: string }
  | { nombre: string; descripcion: string | null }
  // foto: dirección de la foto del mensaje (/api/chat/foto/ID), mientras exista
  | { mensajes: { suyo: boolean; texto: string; fecha: string; foto?: string | null }[] };

export type DenunciaAdmin = {
  id: number;
  tipo: TipoDenuncia;
  motivo: Motivo;
  detalle: string | null;
  copia: CopiaDenuncia | null;
  estado: "Pendiente" | "Resuelta" | "Descartada";
  nota: string | null;
  creada: string;
  revisada: string | null;
  denunciante: string | null;
  denunciadoId: number;
  denunciado: string;
  estadoCuenta: string;
  cuentaEliminada: boolean;
  personasQueDenunciaron: number;
  ofertaId: number | null; // null si ya no existe
};
