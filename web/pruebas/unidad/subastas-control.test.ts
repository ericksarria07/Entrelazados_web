// Manejar una subasta después de crearla: precio mínimo, nueva duración y alargar al final (lib/subastas-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_EXTENSIONES, VENTANA_MINUTOS, alargaAlPujar, diasDeDuracion, leerPrecioMinimo, nuevaFechaFin } from "../../lib/subastas-reglas.ts";

const MIN = 60 * 1000;
const DIA = 24 * 60 * MIN;

test("precio mínimo: vacío es sin mínimo; debe ser mayor que el precio base", () => {
  assert.deepEqual(leerPrecioMinimo(undefined, 100), { precioMinimo: null });
  assert.deepEqual(leerPrecioMinimo(null, 100), { precioMinimo: null });
  assert.deepEqual(leerPrecioMinimo("", 100), { precioMinimo: null });
  assert.deepEqual(leerPrecioMinimo("150.555", 100), { precioMinimo: 150.56 });
  assert.ok("error" in leerPrecioMinimo(100, 100));
  assert.ok("error" in leerPrecioMinimo(99, 100));
  assert.ok("error" in leerPrecioMinimo("abc", 100));
  assert.ok("error" in leerPrecioMinimo(-5, 100));
  assert.ok("error" in leerPrecioMinimo(1e12, 100));
});

test("nueva duración: de 1 a 14 días desde que abrió y al menos 1 hora en el futuro", () => {
  const inicio = new Date("2026-12-01T10:00:00Z");
  const ahora = new Date("2026-12-03T10:00:00Z");
  const r = nuevaFechaFin(5, inicio, ahora);
  assert.ok("fechaFin" in r && r.fechaFin.toISOString() === "2026-12-06T10:00:00.000Z");
  assert.ok("error" in nuevaFechaFin(0, inicio, ahora));
  assert.ok("error" in nuevaFechaFin(15, inicio, ahora));
  assert.ok("error" in nuevaFechaFin(2.5, inicio, ahora));
  assert.ok("error" in nuevaFechaFin("x", inicio, ahora));
  // 2 días desde que abrió = justo ahora: ya pasó
  assert.ok("error" in nuevaFechaFin(2, inicio, ahora));
  assert.ok("error" in nuevaFechaFin(2, inicio, new Date(inicio.getTime() + 2 * DIA - 30 * MIN)));
  assert.ok("fechaFin" in nuevaFechaFin(2, inicio, new Date(inicio.getTime() + 2 * DIA - 61 * MIN)));
});

test("duración configurada en días, redondeada", () => {
  assert.equal(diasDeDuracion("2026-12-01T10:00:00Z", "2026-12-08T10:00:00Z"), 7);
  assert.equal(diasDeDuracion("2026-12-01T10:00:00Z", "2026-12-08T10:04:00Z"), 7);
  assert.equal(diasDeDuracion("2026-12-01T10:00:00Z", "2026-12-01T11:00:00Z"), 1);
});

test("alargar al final: solo en los últimos minutos y con tope", () => {
  const ahora = new Date("2026-12-10T12:00:00Z");
  const pronto = new Date(ahora.getTime() + 2 * MIN);
  assert.equal(alargaAlPujar(pronto, 0, ahora)?.getTime(), ahora.getTime() + VENTANA_MINUTOS * MIN);
  assert.equal(alargaAlPujar(new Date(ahora.getTime() + VENTANA_MINUTOS * MIN), 0, ahora), null);
  assert.equal(alargaAlPujar(new Date(ahora.getTime() + DIA), 0, ahora), null);
  assert.equal(alargaAlPujar(pronto, MAX_EXTENSIONES, ahora), null);
  assert.equal(alargaAlPujar(new Date(ahora.getTime() - MIN), 0, ahora), null);
});
