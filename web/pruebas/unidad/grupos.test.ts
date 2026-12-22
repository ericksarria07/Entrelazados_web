// Compra en grupo (lib/grupos-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { avance, cabeEnDisponible, leerNuevoGrupo, maximoPorTaller, textoCierre } from "../../lib/grupos-reglas.ts";

const ESCALONES = [
  { desde: 50, precio: 45 },
  { desde: 100, precio: 40 },
];

test("abrir: apunta al escalón elegido, o al más grande si no dice", () => {
  assert.deepEqual(leerNuevoGrupo({ escalon: 50, cantidad: 20 }, ESCALONES), { meta: 50, precio: 45, cantidad: 20, dias: 7, radioKm: 30 });
  assert.deepEqual(leerNuevoGrupo({ cantidad: 20, dias: 10, radioKm: 50 }, ESCALONES), { meta: 100, precio: 40, cantidad: 20, dias: 10, radioKm: 50 });
});

test("abrir: errores con su campo", () => {
  const campo = (r: ReturnType<typeof leerNuevoGrupo>) => ("error" in r ? r.campo : null);
  assert.equal(campo(leerNuevoGrupo({ cantidad: 5 }, [])), "escalon");
  assert.equal(campo(leerNuevoGrupo({ escalon: 70, cantidad: 5 }, ESCALONES)), "escalon");
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 0 }, ESCALONES)), "cantidad");
  // Si ya llega solo a la meta, no tiene sentido el grupo
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 50 }, ESCALONES)), "cantidad");
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 10, dias: 2 }, ESCALONES)), "dias");
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 10, dias: 15 }, ESCALONES)), "dias");
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 10, radioKm: 5 }, ESCALONES)), "radioKm");
  assert.equal(campo(leerNuevoGrupo({ escalon: 50, cantidad: 10, radioKm: 30.5 }, ESCALONES)), "radioKm");
});

test("cada taller pone como mucho el 70 % de la meta", () => {
  assert.equal(maximoPorTaller(100), 70);
  assert.equal(maximoPorTaller(50), 35);
  assert.equal(maximoPorTaller(33.33), 23.33);
  assert.equal("error" in leerNuevoGrupo({ escalon: 100, cantidad: 70 }, ESCALONES), false);
  const r = leerNuevoGrupo({ escalon: 100, cantidad: 70.01 }, ESCALONES);
  assert.equal("error" in r && r.campo, "cantidad");
});

test("avance: lleva, falta, porcentaje y logrado", () => {
  assert.deepEqual(avance(80, 100), { lleva: 80, falta: 20, porcentaje: 80, logrado: false });
  assert.deepEqual(avance(120, 100), { lleva: 120, falta: 0, porcentaje: 100, logrado: true });
  assert.equal(avance(33.333, 100).lleva, 33.33);
});

test("la suma no pasa de lo disponible (null = sin límite)", () => {
  assert.equal(cabeEnDisponible(100, null), true);
  assert.equal(cabeEnDisponible(100, 100), true);
  assert.equal(cabeEnDisponible(101, 100), false);
});

test("textoCierre", () => {
  const ahora = Date.parse("2026-12-17T12:00:00Z");
  assert.equal(textoCierre("2026-12-19T17:00:00Z", ahora), "cierra en 2 d 5 h");
  assert.equal(textoCierre("2026-12-17T15:30:00Z", ahora), "cierra en 3 h");
  assert.equal(textoCierre("2026-12-17T12:20:00Z", ahora), "cierra en minutos");
  assert.equal(textoCierre("2026-12-17T11:00:00Z", ahora), "cerrando");
});
