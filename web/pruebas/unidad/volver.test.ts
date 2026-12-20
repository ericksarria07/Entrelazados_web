// ?volver= de /login: solo rutas del propio sitio (lib/volver-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { rutaParaVolver } from "../../lib/volver-reglas.ts";

const SITIO = "https://entrelazados.ericksv.com";

test("acepta rutas propias, con búsqueda y ancla", () => {
  assert.equal(rutaParaVolver("/publicacion/12", SITIO), "/publicacion/12");
  assert.equal(rutaParaVolver("/mercado?oferta=3&comprar=1", SITIO), "/mercado?oferta=3&comprar=1");
  assert.equal(rutaParaVolver("/privacidad#cookies", SITIO), "/privacidad#cookies");
});

test("rechaza otros sitios, también con trucos que el navegador «limpia»", () => {
  for (const v of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r/evil.com", "\t//evil.com", "https://evil.com", "http:evil.com", "javascript:alert(1)", "evil.com", ""]) {
    assert.equal(rutaParaVolver(v, SITIO), null, JSON.stringify(v));
  }
  assert.equal(rutaParaVolver(null, SITIO), null);
});

test("lo codificado se queda en el sitio", () => {
  const r = rutaParaVolver("/%2F/evil.com", SITIO);
  assert.ok(r === null || !r.startsWith("//"), String(r));
});
