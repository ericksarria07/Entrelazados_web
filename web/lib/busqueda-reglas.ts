// ==========================================================================
// BÚSQUEDA POR PALABRAS (Mercado, subastas y Kan)
//
// Antes se buscaba la frase exacta: «cuero vaca» no encontraba «Vaca de cuero». Ahora el texto
// se parte en palabras y CADA una tiene que aparecer en ALGUNA de las columnas (título,
// descripción, categoría...), sin acentos ni mayúsculas (unaccent + ILIKE, como siempre).
// Las palabras cortas de relleno («de», «la», «para»...) no cuentan, salvo que sea lo único
// que se escribió.
//
// El orden pone primero las que tienen más palabras en el TÍTULO (la primera columna).
// Solo arma SQL con marcadores $n: el texto de la persona viaja siempre como parámetro.
// Sin importaciones con "@/", para poder probarla con node --test.
// ==========================================================================

export const MAXIMO_PALABRAS = 6;
const LARGO_MAXIMO = 100;

const RELLENO = new Set(["a", "al", "con", "de", "del", "el", "en", "la", "las", "lo", "los", "o", "para", "por", "u", "un", "una", "y"]);

// Mismo escape que patronLike (lib/utilidades.ts): % y _ escritos por la persona son literales
const patron = (palabra: string) => `%${palabra.replace(/[\\%_]/g, "\\$&")}%`;

export function palabrasDeBusqueda(texto: unknown): string[] {
  const todas = String(texto ?? "")
    .slice(0, LARGO_MAXIMO)
    .split(/\s+/)
    .filter(Boolean);
  const vistas = new Set<string>();
  const unicas = todas.filter((p) => {
    const clave = p.toLowerCase();
    if (vistas.has(clave)) return false;
    vistas.add(clave);
    return true;
  });
  const utiles = unicas.filter((p) => !RELLENO.has(p.toLowerCase()));
  return (utiles.length ? utiles : unicas).slice(0, MAXIMO_PALABRAS);
}

export type Busqueda = { condicion: string; orden: string };

// columnas: expresiones SQL fijas del código (nunca texto de la persona); la primera es el título.
// p: agrega un parámetro y devuelve su marcador ($n), igual que en las rutas.
// Devuelve null si no hay nada que buscar.
export function condicionBusqueda(texto: unknown, columnas: string[], p: (valor: unknown) => string): Busqueda | null {
  const palabras = palabrasDeBusqueda(texto);
  if (!palabras.length || !columnas.length) return null;
  const marcadores = palabras.map((palabra) => p(patron(palabra)));
  const coincide = (columna: string, marcador: string) => `unaccent(${columna}) ILIKE unaccent(${marcador})`;
  const condicion = marcadores.map((m) => `(${columnas.map((c) => coincide(c, m)).join(" OR ")})`).join(" AND ");
  // Cuántas palabras hay en el título (COALESCE: un título nunca es nulo, pero por si acaso)
  const orden = `(${marcadores.map((m) => `COALESCE((${coincide(columnas[0], m)})::int, 0)`).join(" + ")}) DESC`;
  return { condicion, orden };
}
