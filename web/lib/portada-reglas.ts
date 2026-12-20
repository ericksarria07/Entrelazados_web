// Reglas puras de la portada y el inicio (se prueban sin base de datos:
// pruebas/unidad/portada.test.ts). Las consultas están en lib/portada-datos.ts.

// Los 4 grupos de «Lo que encontrás», en el orden de las tarjetas
export const GRUPOS = ["pieles", "herrajes", "suelas", "hilos"] as const;
export type Grupo = (typeof GRUPOS)[number];

const REGLAS: [RegExp, Grupo][] = [
  [/cuero|gamuza|charol|carnaza|forro/, "pieles"],
  [/herraje|hebilla|remache|ojalillo|tachuela|cierre|cremallera/, "herrajes"],
  [/suela|tac[oó]n|plantilla|cambrill|refuerzo|cart[oó]n|espuma/, "suelas"],
  [/hilo|pegamento|cemento|l[aá]tex|cera|aceite|tinte|pintura|sellador/, "hilos"],
];

// A qué tarjeta va una categoría (null si no encaja en ninguna)
export function grupoDeCategoria(nombre: string | null | undefined): Grupo | null {
  const texto = String(nombre ?? "").toLowerCase();
  for (const [patron, grupo] of REGLAS) if (patron.test(texto)) return grupo;
  return null;
}

// "Masaya, León y Granada" (o "Masaya y León", o "Masaya")
export function listaDeLugares(lugares: string[]) {
  const l = lugares.filter(Boolean);
  if (l.length <= 1) return l[0] ?? "";
  return `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`;
}
