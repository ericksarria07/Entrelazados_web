// Recordatorio de reposición (lib/reposicion-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { intervaloDeCompra, puedeAvisarOtraVez, textoCostumbre, textoMinimo, tocaReponer } from "../../lib/reposicion-reglas.ts";

const DIA = 24 * 60 * 60 * 1000;
const ahora = Date.parse("2026-12-19T12:00:00Z");
const hace = (dias: number) => ahora - dias * DIA;

test("el intervalo es el promedio entre compras, con 2 compras o más y como mínimo 7 días", () => {
  assert.equal(intervaloDeCompra([hace(91), hace(61), hace(31)]), 30);
  assert.equal(intervaloDeCompra([hace(31)]), null);
  assert.equal(intervaloDeCompra([]), null);
  assert.equal(intervaloDeCompra([hace(10), hace(9)]), 7);
  // El orden no importa
  assert.equal(intervaloDeCompra([hace(31), hace(91), hace(61)]), 30);
});

test("toca reponer cuando ya pasó el intervalo desde la última compra", () => {
  assert.equal(tocaReponer({ ultima: hace(31), intervalo: 30, ahora }), true);
  assert.equal(tocaReponer({ ultima: hace(29), intervalo: 30, ahora }), false);
});

test("no se repite el aviso antes de max(intervalo, 7 días)", () => {
  assert.equal(puedeAvisarOtraVez(null, 30, ahora), true);
  assert.equal(puedeAvisarOtraVez(hace(1), 30, ahora), false);
  assert.equal(puedeAvisarOtraVez(hace(31), 30, ahora), true);
  assert.equal(puedeAvisarOtraVez(hace(6), null, ahora), false);
  assert.equal(puedeAvisarOtraVez(hace(8), null, ahora), true);
});

test("textos del aviso", () => {
  assert.equal(textoMinimo("Suelas", "pares", 12, 30).titulo, "Te quedan 12 pares de suelas");
  assert.match(textoCostumbre("Suelas", 30).mensaje, /cada 30 días/);
});
