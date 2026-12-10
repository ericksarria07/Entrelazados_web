// Búsqueda por palabras (lib/busqueda-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAXIMO_PALABRAS, condicionBusqueda, palabrasDeBusqueda } from "../../lib/busqueda-reglas.ts";

function armar(texto: unknown, columnas = ["o.titulo", "o.descripcion"]) {
  const params: unknown[] = [];
  const p = (v: unknown) => `$${params.push(v)}`;
  return { busqueda: condicionBusqueda(texto, columnas, p), params };
}

test("parte el texto en palabras, sin repetidas ni de relleno", () => {
  assert.deepEqual(palabrasDeBusqueda("  cuero   de vaca "), ["cuero", "vaca"]);
  assert.deepEqual(palabrasDeBusqueda("Cuero cuero CUERO"), ["Cuero"]);
  assert.deepEqual(palabrasDeBusqueda("hilo\tencerado\npara suela"), ["hilo", "encerado", "suela"]);
});

test("si solo se escribió relleno, se busca igual", () => {
  assert.deepEqual(palabrasDeBusqueda("de la"), ["de", "la"]);
});

test("como máximo unas pocas palabras y un largo limitado", () => {
  assert.equal(palabrasDeBusqueda("a1 b2 c3 d4 e5 f6 g7 h8").length, MAXIMO_PALABRAS);
  assert.ok(palabrasDeBusqueda("x".repeat(500))[0].length <= 100);
});

test("sin texto no hay búsqueda", () => {
  for (const v of ["", "   ", null, undefined]) assert.equal(armar(v).busqueda, null);
  assert.equal(condicionBusqueda("cuero", [], () => "$1"), null);
});

test("cada palabra en alguna columna, con parámetros y sin acentos", () => {
  const { busqueda, params } = armar("cuero vaca");
  assert.deepEqual(params, ["%cuero%", "%vaca%"]);
  assert.equal(
    busqueda!.condicion,
    "(unaccent(o.titulo) ILIKE unaccent($1) OR unaccent(o.descripcion) ILIKE unaccent($1)) AND " +
      "(unaccent(o.titulo) ILIKE unaccent($2) OR unaccent(o.descripcion) ILIKE unaccent($2))"
  );
});

test("el orden cuenta las palabras en el título, sin parámetros nuevos", () => {
  const { busqueda, params } = armar("cuero vaca");
  assert.equal(params.length, 2);
  assert.match(busqueda!.orden, /^\(COALESCE\(\(unaccent\(o\.titulo\) ILIKE unaccent\(\$1\)\)::int, 0\) \+ COALESCE\(\(unaccent\(o\.titulo\) ILIKE unaccent\(\$2\)\)::int, 0\)\) DESC$/);
});

test("% y _ escritos por la persona se buscan literales; el texto nunca entra al SQL", () => {
  const { busqueda, params } = armar("50% a_b'); DROP TABLE x;--");
  assert.deepEqual(params, ["%50\\%%", "%a\\_b');%", "%DROP%", "%TABLE%", "%x;--%"]);
  assert.ok(!busqueda!.condicion.includes("DROP"));
});
