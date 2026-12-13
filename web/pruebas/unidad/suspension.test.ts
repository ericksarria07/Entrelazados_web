// Suspender una cuenta con motivo (lib/suspension-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { finSuspension, suspensionVigente, textoSuspension, validarSuspension } from "../../lib/suspension-reglas.ts";

test("el motivo es obligatorio, de 10 a 300 caracteres, y se limpian los espacios", () => {
  assert.ok("error" in validarSuspension({}));
  assert.ok("error" in validarSuspension({ motivo: "   corto   " }));
  assert.ok("error" in validarSuspension({ motivo: "x".repeat(301) }));
  assert.deepEqual(validarSuspension({ motivo: "  Publicó   cuero\nrobado  " }), { motivo: "Publicó cuero robado", dias: null });
});

test("los días son opcionales, enteros de 1 a 90", () => {
  const motivo = "Fraude reiterado en ventas";
  assert.deepEqual(validarSuspension({ motivo, dias: "" }), { motivo, dias: null });
  assert.deepEqual(validarSuspension({ motivo, dias: "7" }), { motivo, dias: 7 });
  assert.deepEqual(validarSuspension({ motivo, dias: 90 }), { motivo, dias: 90 });
  for (const dias of [0, 91, 1.5, "abc", -3]) assert.ok("error" in validarSuspension({ motivo, dias }), String(dias));
});

test("fin y vigencia de la suspensión", () => {
  const desde = new Date("2026-12-12T12:00:00Z");
  assert.equal(finSuspension(null, desde), null);
  assert.equal(finSuspension(3, desde)?.toISOString(), "2026-12-15T12:00:00.000Z");
  assert.equal(suspensionVigente(null), true);
  assert.equal(suspensionVigente("2026-12-15T12:00:00Z", desde), true);
  assert.equal(suspensionVigente("2026-12-12T11:59:00Z", desde), false);
});

test("el texto dice el motivo y hasta cuándo, en hora de Nicaragua", () => {
  assert.equal(textoSuspension("Fraude reiterado.", null), "Tu cuenta está suspendida: Fraude reiterado. La suspensión no tiene fecha de fin.");
  const t = textoSuspension("Fraude reiterado", "2026-12-15T18:00:00Z");
  assert.match(t, /^Tu cuenta está suspendida: Fraude reiterado\. La suspensión termina el 15 de diciembre de 2026.*12:00.*\(hora de Nicaragua\)\.$/);
  assert.equal(textoSuspension(null, null), "Tu cuenta ha sido suspendida por el administrador. La suspensión no tiene fecha de fin.");
});
