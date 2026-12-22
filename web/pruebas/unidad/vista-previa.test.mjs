// Cuándo se puede vaciar la base de una vista previa (scripts/vista-previa-reglas.mjs)
import assert from "node:assert/strict";
import { test } from "node:test";
import { PROYECTO, RAMAS_INTOCABLES, motivoParaNoVaciar } from "../../scripts/vista-previa-reglas.mjs";

const previa = { proyecto: PROYECTO, rama: "br-ejemplo-de-previa-bd000000" };
const caso = (cambios = {}) => motivoParaNoVaciar({ vercel: "1", entorno: "preview", directa: previa, app: previa, ...cambios });

test("la rama de una vista previa se puede vaciar", () => {
  assert.equal(caso(), null);
});

test("fuera del build de una vista previa, nunca", () => {
  for (const entorno of ["production", "development", "local", "", undefined]) assert.ok(caso({ entorno }), String(entorno));
  for (const vercel of [undefined, "", "0"]) assert.ok(caso({ vercel }), String(vercel));
});

test("producción y pruebas, nunca, en ninguna de las dos conexiones", () => {
  assert.equal(RAMAS_INTOCABLES.length, 2);
  for (const rama of RAMAS_INTOCABLES) {
    const base = { proyecto: PROYECTO, rama };
    assert.ok(caso({ directa: base, app: base }), rama);
    assert.ok(caso({ directa: base }), rama);
    assert.ok(caso({ app: base }), rama);
  }
});

test("si la base no dice dónde está, o es otro proyecto, nunca", () => {
  for (const mala of [undefined, {}, { proyecto: PROYECTO }, { proyecto: PROYECTO, rama: "" }, { proyecto: PROYECTO, rama: null }, { rama: previa.rama }, { ...previa, rama: "production" }, { ...previa, proyecto: "otro" }]) {
    assert.ok(caso({ directa: mala }), JSON.stringify(mala));
    assert.ok(caso({ app: mala }), JSON.stringify(mala));
  }
});

test("dos ramas distintas, nunca", () => {
  assert.ok(caso({ app: { ...previa, rama: "br-otra-previa-bd111111" } }));
});
