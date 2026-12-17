// Primeros pasos de /inicio (lib/primeros-pasos-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { avance, type EstadoCuenta, pasosDe } from "../../lib/primeros-pasos-reglas.ts";

const NADA: EstadoCuenta = { foto: false, ubicacion: false, verificacion: false, publicaciones: 0, pedidos: 0, alertas: 0 };

test("el proveedor tiene foto, ubicación, publicar y verificación", () => {
  const pasos = pasosDe("Proveedor", NADA)!;
  assert.deepEqual(pasos.map((p) => p.id), ["foto", "ubicacion", "publicar", "verificacion"]);
  assert.deepEqual(avance(pasos), { hechos: 0, total: 4, completo: false });
});

test("el emprendedor tiene foto, ubicación, cotización y alerta", () => {
  const pasos = pasosDe("emprendedor", NADA)!;
  assert.deepEqual(pasos.map((p) => p.id), ["foto", "ubicacion", "pedido", "alerta"]);
  assert.equal(pasos.find((p) => p.id === "pedido")!.href, "/mercado#tab-pedidos");
});

test("el administrador no tiene primeros pasos", () => {
  assert.equal(pasosDe("Administrador", NADA), null);
});

test("cada paso se marca con su dato y la cuenta queda completa con los cuatro", () => {
  const parcial = pasosDe("Proveedor", { ...NADA, foto: true, publicaciones: 3 })!;
  assert.deepEqual(parcial.filter((p) => p.hecho).map((p) => p.id), ["foto", "publicar"]);
  assert.equal(avance(parcial).hechos, 2);
  const todo = pasosDe("Emprendedor", { ...NADA, foto: true, ubicacion: true, pedidos: 1, alertas: 2 })!;
  assert.equal(avance(todo).completo, true);
});

test("pedidos y alertas no cuentan para el proveedor (ni publicaciones para el emprendedor)", () => {
  assert.equal(avance(pasosDe("Proveedor", { ...NADA, pedidos: 5, alertas: 5 })!).hechos, 0);
  assert.equal(avance(pasosDe("Emprendedor", { ...NADA, publicaciones: 5, verificacion: true })!).hechos, 0);
});
