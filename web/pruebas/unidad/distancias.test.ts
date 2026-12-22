// Reglas de las distancias (lib/distancias-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Distancia, RADIO, aKm, clavePunto, leerPunto, metrosEnLineaRecta, textoDistancia, textoDuracion, textoRadio, redondearKm } from "../../lib/distancias-reglas.ts";

const base: Distancia = { km: 95, minutos: 92, porCarretera: true, aproximada: false, mismoDepartamento: false, miPuntoMarcado: true };

test("leerPunto acepta puntos de Nicaragua y los deja con 4 decimales", () => {
  assert.deepEqual(leerPunto({ lat: 12.136389, lng: -86.251389 }), { lat: 12.1364, lng: -86.2514 });
  assert.ok(leerPunto({ lat: 12.1667, lng: -83.0333 }), "Isla Grande del Maíz");
});

test("leerPunto rechaza lo que no es un punto de Nicaragua", () => {
  for (const v of [null, undefined, "12,-86", {}, { lat: "12.1", lng: -86.2 }, { lat: NaN, lng: -86 }, { lat: 9.93, lng: -84.08 }, { lat: -86.25, lng: 12.13 }]) {
    assert.equal(leerPunto(v), null, JSON.stringify(v));
  }
});

test("clavePunto siempre lleva 4 decimales", () => {
  assert.equal(clavePunto({ lat: 12.1, lng: -86 }), "12.1000,-86.0000");
});

test("la línea recta de Managua a León ronda los 76 km y es igual en los dos sentidos", () => {
  const managua = { lat: 12.1364, lng: -86.2514 };
  const leon = { lat: 12.4379, lng: -86.878 };
  const m = metrosEnLineaRecta(managua, leon);
  assert.ok(m > 74_000 && m < 78_000, String(m));
  assert.ok(Math.abs(m - metrosEnLineaRecta(leon, managua)) < 1e-6);
  assert.equal(metrosEnLineaRecta(leon, leon), 0);
});

test("los km van enteros", () => {
  assert.equal(aKm(95_376.5), 95);
  assert.equal(aKm(400), 0);
});

test("textoDuracion", () => {
  assert.equal(textoDuracion(0), "1 min");
  assert.equal(textoDuracion(45), "45 min");
  assert.equal(textoDuracion(60), "1 h");
  assert.equal(textoDuracion(92), "1 h 32 min");
});

test("textoDistancia dice cómo se midió", () => {
  assert.equal(textoDistancia(base), "A 95 km por carretera (1 h 32 min en carro)");
  assert.equal(textoDistancia({ ...base, aproximada: true }), "A unos 95 km por carretera (1 h 32 min en carro)");
  assert.equal(textoDistancia({ ...base, km: 76, minutos: null, porCarretera: false }), "A unos 76 km en línea recta");
  assert.equal(textoDistancia({ ...base, km: 0, minutos: 2 }), "A menos de 1 km por carretera (2 min en carro)");
  assert.equal(textoDistancia({ ...base, km: 0, aproximada: true, mismoDepartamento: true }), "En tu departamento");
  // Con los dos puntos marcados sí se dicen los km, aunque sea el mismo departamento
  assert.equal(textoDistancia({ ...base, km: 8, minutos: 15, mismoDepartamento: true }), "A 8 km por carretera (15 min en carro)");
});

test("el máximo del control de cercanía es todo el país", () => {
  assert.equal(textoRadio(RADIO.maximo), "Todo el país");
  assert.equal(textoRadio(30), "30 km");
});

test("el punto de otra persona se redondea a ~1 km", () => {
  assert.equal(redondearKm(12.4879), 12.49);
  assert.equal(redondearKm(-86.878), -86.88);
});
