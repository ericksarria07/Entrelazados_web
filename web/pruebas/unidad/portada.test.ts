// A qué tarjeta de «Lo que encontrás» va cada categoría (lib/portada-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { grupoDeCategoria, listaDeLugares } from "../../lib/portada-reglas.ts";

test("las 15 categorías del sitio van a su tarjeta", () => {
  const esperado: [string, string][] = [
    ["Cuero Bovino / Vacuno", "pieles"],
    ["Cuero Caprino / Ovino", "pieles"],
    ["Cuero Charol y Acabados Especiales", "pieles"],
    ["Gamuza y Carnaza", "pieles"],
    ["Forros Textiles y Sintéticos", "pieles"],
    ["Herrajes, Hebillas y Mosquetones", "herrajes"],
    ["Remaches, Ojalillos y Tachuelas", "herrajes"],
    ["Cierres, Cremalleras y Deslizadores", "herrajes"],
    ["Suelas, Tacones y Tapas (Calzado)", "suelas"],
    ["Plantillas de Armado y Cambrillones", "suelas"],
    ["Refuerzos, Cartón Fibra y Espuma EVA", "suelas"],
    ["Hilos Encerados y Trenzados", "hilos"],
    ["Pegamentos, Cemento de Contacto y Látex", "hilos"],
    ["Ceras, Aceites y Acondicionadores", "hilos"],
    ["Tintes, Pintura para Cantos y Selladores", "hilos"],
  ];
  for (const [categoria, grupo] of esperado) assert.equal(grupoDeCategoria(categoria), grupo, categoria);
});

test("una categoría que no encaja no va a ninguna tarjeta", () => {
  assert.equal(grupoDeCategoria("Algo nuevo"), null);
  assert.equal(grupoDeCategoria(null), null);
});

test("lista de lugares en español", () => {
  assert.equal(listaDeLugares([]), "");
  assert.equal(listaDeLugares(["Masaya"]), "Masaya");
  assert.equal(listaDeLugares(["Masaya", "León"]), "Masaya y León");
  assert.equal(listaDeLugares(["Masaya", "León", "Granada"]), "Masaya, León y Granada");
});
