// Filtros del Mercado que vienen en la dirección y la consulta de ofertas que les corresponde. Los usan el
// servidor (manda la primera página ya armada, mercado/page.tsx) y el navegador (Mercado.tsx): si los dos
// arman la misma consulta, el navegador no la repite.
import { RADIO } from "./distancias-reglas.ts";

export const POR_PAGINA_OFERTAS = 10;

// "Mostrando solo...": una publicación (?oferta=ID) o un proveedor (?proveedor=ID)
export type FiltroFijo = { tipo: "oferta" | "proveedor"; id: number; texto: string } | null;
export type Filtros = { q: string; categoria: string; km: number };

// categoria null: es un enlace viejo con el nombre («Cuero Vacuno») y hace falta la lista de categorías
export function filtrosDeLaDireccion(leer: (nombre: string) => string | null): {
  texto: string;
  categoria: string | null;
  km: number;
  fijo: FiltroFijo;
} {
  const categoria = leer("categoria");
  const oferta = parseInt(leer("oferta") ?? "", 10);
  const proveedor = parseInt(leer("proveedor") ?? "", 10);
  let fijo: FiltroFijo = null;
  if (oferta > 0) fijo = { tipo: "oferta", id: oferta, texto: "Mostrando la publicación del aviso que abriste." };
  else if (proveedor > 0) fijo = { tipo: "proveedor", id: proveedor, texto: `Mostrando las publicaciones de ${leer("nombre") || "este proveedor"}.` };
  return {
    texto: leer("q") ?? "",
    categoria: !categoria ? "todos" : /^\d+$/.test(categoria) ? categoria : null,
    km: Number(leer("radio")) || RADIO.maximo,
    fijo,
  };
}

// Texto y categoría del buscador (también los usan las subastas)
export function consultaBusqueda(filtros: Pick<Filtros, "q" | "categoria"> | null): URLSearchParams {
  const p = new URLSearchParams();
  if (filtros?.q) p.set("q", filtros.q);
  if (filtros?.categoria && filtros.categoria !== "todos") p.set("categoria", filtros.categoria);
  return p;
}

// Lo que va en /api/ofertas?… Con un filtro fijo se ignoran el buscador y la distancia
export function consultaOfertas(filtros: Filtros, fijo: FiltroFijo, pagina: number): URLSearchParams {
  const p = fijo ? new URLSearchParams() : consultaBusqueda(filtros);
  p.set("pagina", String(pagina));
  p.set("porPagina", String(POR_PAGINA_OFERTAS));
  if (fijo) p.set(fijo.tipo === "oferta" ? "id" : "proveedorId", String(fijo.id));
  else if (filtros.km < RADIO.maximo) p.set("maxKm", String(filtros.km));
  return p;
}
