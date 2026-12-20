// Cómo se ve una publicación sin foto según su categoría (lib/categoria-visual.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { VISUAL_POR_DEFECTO, visualDeCategoria } from "../../lib/categoria-visual.ts";

const CATEGORIAS = [
  "Ceras, Aceites y Acondicionadores",
  "Cierres, Cremalleras y Deslizadores",
  "Cuero Bovino / Vacuno",
  "Cuero Caprino / Ovino",
  "Cuero Charol y Acabados Especiales",
  "Forros Textiles y Sintéticos",
  "Gamuza y Carnaza",
  "Herrajes, Hebillas y Mosquetones",
  "Hilos Encerados y Trenzados",
  "Pegamentos, Cemento de Contacto y Látex",
  "Plantillas de Armado y Cambrillones",
  "Refuerzos, Cartón Fibra y Espuma EVA",
  "Remaches, Ojalillos y Tachuelas",
  "Suelas, Tacones y Tapas (Calzado)",
  "Tintes, Pintura para Cantos y Selladores",
];

test("las 15 categorías del sitio tienen su propio ícono y tono", () => {
  for (const c of CATEGORIAS) assert.notDeepEqual(visualDeCategoria(c), VISUAL_POR_DEFECTO, c);
});

test("los cueros se distinguen: charol, caprino y vacuno", () => {
  assert.equal(visualDeCategoria("Cuero Charol y Acabados Especiales").icono, "sparkles");
  assert.equal(visualDeCategoria("Cuero Caprino / Ovino").tono, "#8a5a2b");
  assert.equal(visualDeCategoria("Cuero Bovino / Vacuno").tono, "#7a3b1d");
});

test("una categoría desconocida o vacía usa la de por defecto", () => {
  assert.deepEqual(visualDeCategoria("Algo nuevo"), VISUAL_POR_DEFECTO);
  assert.deepEqual(visualDeCategoria(null), VISUAL_POR_DEFECTO);
  assert.deepEqual(visualDeCategoria(""), VISUAL_POR_DEFECTO);
});
