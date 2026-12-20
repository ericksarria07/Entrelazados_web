// Cómo se ve una publicación sin foto: el ícono y el tono de cuero según su categoría
// (componentes/sitio/PortadaMaterial.tsx). Se decide por palabras del nombre, así una categoría
// nueva del administrador cae en la más parecida o en la de por defecto.
export type VisualCategoria = { icono: string; tono: string };

const REGLAS: [RegExp, VisualCategoria][] = [
  [/charol/, { icono: "sparkles", tono: "#4a1f2a" }],
  [/caprino|\bovino|cabra|oveja/, { icono: "paw", tono: "#8a5a2b" }],
  [/bovino|vacuno|cuero/, { icono: "paw", tono: "#7a3b1d" }],
  [/gamuza|carnaza/, { icono: "texture", tono: "#9c6a3c" }],
  [/forro/, { icono: "layers-subtract", tono: "#5c4a3d" }],
  [/herraje|hebilla|mosquet/, { icono: "tool", tono: "#5b5f66" }],
  [/remache|ojalillo|tachuela/, { icono: "hammer", tono: "#6b5e4f" }],
  [/cierre|cremallera/, { icono: "stack-2", tono: "#4d4d55" }],
  [/hilo/, { icono: "needle-thread", tono: "#6d4c2f" }],
  [/pegamento|cemento|l[aá]tex/, { icono: "bottle", tono: "#8a6a1f" }],
  [/cera|aceite|acondicionador/, { icono: "droplet", tono: "#7a5520" }],
  [/tinte|pintura|sellador/, { icono: "palette", tono: "#5a2d3c" }],
  [/suela|tac[oó]n|tapa/, { icono: "shoe", tono: "#3b2a22" }],
  [/plantilla|cambrill/, { icono: "ruler-2", tono: "#6b4a32" }],
  [/refuerzo|cart[oó]n|espuma|eva\b/, { icono: "stack-2", tono: "#7a6a55" }],
];

export const VISUAL_POR_DEFECTO: VisualCategoria = { icono: "package", tono: "#6b4a32" };

export function visualDeCategoria(nombre: string | null | undefined): VisualCategoria {
  const texto = String(nombre ?? "").toLowerCase();
  for (const [patron, visual] of REGLAS) if (patron.test(texto)) return visual;
  return VISUAL_POR_DEFECTO;
}
