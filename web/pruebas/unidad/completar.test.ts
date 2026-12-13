// Completar un trato lo confirman los dos (lib/tratos-estados.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { DIAS_CONFIRMAR, leerFaltaAlgo, pasoCompletar, seCompletaEl } from "../../lib/tratos-estados.ts";

test("la primera parte lo pide, la otra lo confirma y quien pidió no puede confirmar", () => {
  assert.equal(pasoCompletar(null, 5), "pedir");
  assert.equal(pasoCompletar(undefined, 5), "pedir");
  assert.equal(pasoCompletar(7, 5), "confirmar");
  const r = pasoCompletar(5, 5);
  assert.ok(typeof r === "object" && /otra parte/.test(r.error));
});

test(`se completa solo ${DIAS_CONFIRMAR} días después de pedirlo`, () => {
  assert.equal(seCompletaEl("2026-12-13T10:00:00Z").toISOString(), "2026-12-20T10:00:00.000Z");
});

test("«Falta algo» pide un motivo de 5 a 300 caracteres", () => {
  assert.ok("error" in leerFaltaAlgo(""));
  assert.ok("error" in leerFaltaAlgo("  no "));
  assert.ok("error" in leerFaltaAlgo("x".repeat(301)));
  assert.deepEqual(leerFaltaAlgo("  Faltan   2 pares\n de suela "), { motivo: "Faltan 2 pares de suela" });
});
