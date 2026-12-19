// Inventario del taller (lib/inventario-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { aUnidadDeMaterial, bajoMinimo, esMaterial, faltante, leerCantidad, materialDeCategoria } from "../../lib/inventario-reglas.ts";

test("cada categoría del mercado va a su material de la calculadora", () => {
  assert.equal(materialDeCategoria("Cuero Bovino / Vacuno"), "cuero");
  assert.equal(materialDeCategoria("Suelas, Tacones y Tapas (Calzado)"), "suela");
  assert.equal(materialDeCategoria("Hilos Encerados y Trenzados"), "hilo");
  assert.equal(materialDeCategoria("Herrajes, Hebillas y Mosquetones"), "hebillas");
  assert.equal(materialDeCategoria("Ceras, Aceites y Acondicionadores"), null);
  assert.equal(materialDeCategoria(null), null);
});

test("la compra se pasa a la unidad del material; si no se puede comparar, no se suma", () => {
  assert.equal(aUnidadDeMaterial(10, "m²", "cuero"), 107.64); // 10 m² ≈ 107.64 pie²
  assert.equal(aUnidadDeMaterial(50, "por pie²", "cuero"), 50);
  assert.equal(aUnidadDeMaterial(2, "docena", "suela"), 24);
  assert.equal(aUnidadDeMaterial(1.5, "kg", "pegamento"), 1500);
  assert.equal(aUnidadDeMaterial(3, "carrete", "hilo"), null);
  assert.equal(aUnidadDeMaterial(0, "pie²", "cuero"), null);
});

test("lo que falta nunca es negativo y el mínimo avisa solo si está puesto", () => {
  assert.equal(faltante(287.5, 100), 187.5);
  assert.equal(faltante(50, 80), 0);
  assert.equal(faltante(10, -5), 10);
  assert.equal(bajoMinimo(12, 30), true);
  assert.equal(bajoMinimo(30, 30), false);
  assert.equal(bajoMinimo(0, null), false);
});

test("leerCantidad acepta números (con coma) y rechaza lo demás", () => {
  assert.deepEqual(leerCantidad("12,5"), { valor: 12.5 });
  assert.deepEqual(leerCantidad(3.456), { valor: 3.46 });
  assert.deepEqual(leerCantidad(undefined), { valor: undefined });
  assert.deepEqual(leerCantidad("", { permiteVacio: true }), { valor: null });
  assert.ok("error" in leerCantidad(""));
  assert.ok("error" in leerCantidad(-1));
  assert.ok("error" in leerCantidad("abc"));
  assert.ok("error" in leerCantidad(true));
  assert.equal(esMaterial("cuero"), true);
  assert.equal(esMaterial("toString"), false);
});
