// Filtros del Mercado en la dirección (lib/mercado-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { consultaOfertas, filtrosDeLaDireccion } from "../../lib/mercado-reglas.ts";

const leer = (busqueda: string) => {
  const p = new URLSearchParams(busqueda);
  return filtrosDeLaDireccion((n) => p.get(n));
};
const consulta = (busqueda: string) => {
  const { texto, categoria, km, fijo } = leer(busqueda);
  return consultaOfertas({ q: texto.trim(), categoria: categoria ?? "todos", km }, fijo, 1).toString();
};

test("sin filtros: la primera página completa", () => {
  assert.deepEqual(leer(""), { texto: "", categoria: "todos", km: 500, fijo: null });
  assert.equal(consulta(""), "pagina=1&porPagina=10");
});

test("texto, categoría con número y radio", () => {
  assert.equal(consulta("q=+cuero+&categoria=3&radio=50"), "q=cuero&categoria=3&pagina=1&porPagina=10&maxKm=50");
  assert.equal(consulta("radio=abc"), "pagina=1&porPagina=10");
});

test("un enlace viejo con el nombre de la categoría espera la lista", () => {
  assert.equal(leer("categoria=Cuero+Vacuno").categoria, null);
});

test("una publicación o un proveedor ignoran el buscador y la distancia", () => {
  assert.equal(consulta("oferta=7&q=cuero&radio=50"), "pagina=1&porPagina=10&id=7");
  assert.equal(consulta("proveedor=4&nombre=Ana"), "pagina=1&porPagina=10&proveedorId=4");
  assert.equal(leer("proveedor=4&nombre=Ana").fijo?.texto, "Mostrando las publicaciones de Ana.");
  assert.equal(leer("oferta=-1").fijo, null);
});
