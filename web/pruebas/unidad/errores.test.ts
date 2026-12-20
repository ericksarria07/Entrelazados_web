// Registro de errores del servidor: qué se guarda y cómo se agrupa (lib/errores-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_MENSAJE,
  MAX_PILA,
  describirError,
  firmaError,
  normalizarMensaje,
  normalizarRuta,
  ocultarDatos,
  prepararError,
  primeraLinea,
  recortar,
} from "../../lib/errores-reglas.ts";

test("oculta conexiones, tokens y correos", () => {
  const texto = ocultarDatos(
    "falló postgresql://usuario:clave@ep-x.neon.tech/neondb con Bearer abc.def-ghi para ana@correo.com " +
      "jwt eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MX0.firma hash " +
      "a".repeat(64) +
      " en /restablecer?token=secreto123&x=1"
  );
  for (const filtrado of ["usuario:clave", "ep-x.neon.tech", "abc.def-ghi", "ana@correo.com", "eyJhbGciOiJIUzI1NiJ9", "a".repeat(64), "secreto123"]) {
    assert.ok(!texto.includes(filtrado), `quedó «${filtrado}» en: ${texto}`);
  }
  assert.match(texto, /postgresql:\/\/\[conexión\]/);
  assert.match(texto, /Bearer \[token\]/);
  assert.match(texto, /\[correo\]/);
  assert.match(texto, /token=\[oculto\]&x=1/);
});

test("el mismo error con otros ids o números tiene la misma firma", () => {
  assert.equal(normalizarMensaje("No existe la oferta 12"), normalizarMensaje("No existe la oferta 13"));
  assert.equal(normalizarMensaje("Falló a las 10:32:05 (pid 4411)"), normalizarMensaje("Falló a las 11:01:59 (pid 9)"));
  assert.equal(
    normalizarMensaje("sesión 3f2b8c1e-9d4a-4c11-8f00-1234567890ab"),
    normalizarMensaje("sesión 00000000-0000-4000-8000-000000000000")
  );
  assert.equal(firmaError("get", "/api/ofertas/12", "No existe la oferta 12"), firmaError("GET", "/api/ofertas/99?x=1", "No existe la oferta 99"));
});

test("errores distintos tienen firmas distintas", () => {
  const base = firmaError("GET", "/api/ofertas", "relation \"ofertas\" does not exist");
  assert.notEqual(base, firmaError("POST", "/api/ofertas", "relation \"ofertas\" does not exist"));
  assert.notEqual(base, firmaError("GET", "/api/subastas", "relation \"ofertas\" does not exist"));
  assert.notEqual(base, firmaError("GET", "/api/ofertas", "relation \"subastas\" does not exist"));
  assert.match(base, /^[a-f0-9]{64}$/);
});

test("la ruta cambia los ids por :id y quita la consulta", () => {
  assert.equal(normalizarRuta("/api/ofertas/12/fotos/3?pagina=2"), "/api/ofertas/:id/fotos/:id");
  assert.equal(normalizarRuta("/api/v2/estadisticas"), "/api/v2/estadisticas");
  assert.equal(normalizarRuta("?solo=consulta"), "/");
});

test("recorta mensajes y pilas largas", () => {
  assert.equal(recortar("corto", 10), "corto");
  const largo = recortar("x".repeat(20), 10);
  assert.equal(largo.length, 10);
  assert.ok(largo.endsWith("…"));
  const e = new Error("m".repeat(MAX_MENSAJE * 2));
  e.stack = "s".repeat(MAX_PILA * 2);
  const fila = prepararError(e, "get", "/api/x");
  assert.equal(fila.mensaje.length, MAX_MENSAJE);
  assert.equal(fila.pila?.length, MAX_PILA);
  assert.equal(fila.metodo, "GET");
});

test("describe cualquier cosa que se lance", () => {
  assert.equal(describirError(new TypeError("malo")).mensaje, "malo");
  assert.equal(describirError("texto").mensaje, "texto");
  assert.equal(describirError({ codigo: 1 }).mensaje, '{"codigo":1}');
  assert.equal(describirError(undefined).mensaje, "undefined");
  assert.equal(describirError(new Error("")).mensaje, "Error");
});

test("prepararError oculta los datos también en la pila", () => {
  const e = new Error("no se pudo con ana@correo.com");
  e.stack = "Error: no se pudo con ana@correo.com\n    at algo (archivo.ts:1:1)";
  const fila = prepararError(e, "POST", "/api/login");
  assert.ok(!fila.mensaje.includes("ana@correo.com"));
  assert.ok(!fila.pila?.includes("ana@correo.com"));
});

test("primera línea para el correo", () => {
  assert.equal(primeraLinea("arriba\nabajo"), "arriba");
  assert.ok(primeraLinea("z".repeat(500)).length <= 160);
});
