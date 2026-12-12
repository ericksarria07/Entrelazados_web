// Verificación con documentos: estados y motivo del rechazo (lib/verificacion-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { esTipoDocumento, estadoVerificacion, leerMotivoRechazo, puedeEnviar } from "../../lib/verificacion-reglas.ts";

test("estado: sin fila o 'Pendiente' sin enviar es «sin-enviar»; con enviada_en, «en-revision»", () => {
  assert.equal(estadoVerificacion(null), "sin-enviar");
  assert.equal(estadoVerificacion(undefined), "sin-enviar");
  assert.equal(estadoVerificacion({ estado: "Pendiente", enviadaEn: null }), "sin-enviar");
  assert.equal(estadoVerificacion({ estado: null, enviadaEn: null }), "sin-enviar");
  assert.equal(estadoVerificacion({ estado: "Pendiente", enviadaEn: new Date() }), "en-revision");
});

test("estado: Verificado y Rechazado mandan aunque haya enviada_en", () => {
  assert.equal(estadoVerificacion({ estado: "Verificado", enviadaEn: null }), "verificado");
  assert.equal(estadoVerificacion({ estado: "Verificado", enviadaEn: new Date() }), "verificado");
  assert.equal(estadoVerificacion({ estado: "Rechazado", enviadaEn: new Date() }), "rechazado");
});

test("solo se mandan documentos sin enviar o después de un rechazo", () => {
  assert.equal(puedeEnviar("sin-enviar"), true);
  assert.equal(puedeEnviar("rechazado"), true);
  assert.equal(puedeEnviar("en-revision"), false);
  assert.equal(puedeEnviar("verificado"), false);
});

test("motivo del rechazo: obligatorio, sin espacios de más y con largo máximo", () => {
  assert.ok("error" in leerMotivoRechazo(undefined));
  assert.ok("error" in leerMotivoRechazo("   "));
  assert.ok("error" in leerMotivoRechazo("mal"));
  assert.ok("error" in leerMotivoRechazo(42));
  assert.ok("error" in leerMotivoRechazo("x".repeat(301)));
  assert.deepEqual(leerMotivoRechazo("  La foto   está\nborrosa.  "), { motivo: "La foto está borrosa." });
  assert.deepEqual(leerMotivoRechazo("x".repeat(300)), { motivo: "x".repeat(300) });
});

test("tipos de documento: solo identidad y selfie", () => {
  assert.equal(esTipoDocumento("identidad"), true);
  assert.equal(esTipoDocumento("selfie"), true);
  assert.equal(esTipoDocumento("pasaporte"), false);
  assert.equal(esTipoDocumento("../identidad"), false);
});
