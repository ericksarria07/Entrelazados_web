// Correos temporales que no se aceptan en el registro (lib/correos-temporales.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { esCorreoTemporal } from "../../lib/correos-temporales.ts";

test("reconoce los servicios de la lista, con mayúsculas y subdominios", () => {
  for (const correo of ["a@mailinator.com", "A@MailInator.COM", "a@buzon.mailinator.com", "a@yopmail.com", "a@yopmail.com."]) {
    assert.equal(esCorreoTemporal(correo), true, correo);
  }
});

test("deja pasar los correos de siempre y los dominios que solo se parecen", () => {
  for (const correo of [
    "taller@gmail.com",
    "ventas@curtiembre.com.ni",
    "mailinator.com@gmail.com",
    "a@nomailinator.com",
    "a@mailinator.com.ni",
    "alias@privaterelay.appleid.com",
  ]) {
    assert.equal(esCorreoTemporal(correo), false, correo);
  }
});
