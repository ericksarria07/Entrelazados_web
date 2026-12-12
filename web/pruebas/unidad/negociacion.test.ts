// Negociar el precio de una compra directa (lib/negociacion-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_RONDAS, impedimentoPropuesta, leerPrecioPropuesto, textoRonda } from "../../lib/negociacion-reglas.ts";

test("precio propuesto: mayor que 0 y menor que el de la publicación", () => {
  assert.deepEqual(leerPrecioPropuesto(80, 100), { precio: 80 });
  assert.deepEqual(leerPrecioPropuesto("80,555", 100), { precio: 80.56 });
  assert.deepEqual(leerPrecioPropuesto(" 99.99 ", 100), { precio: 99.99 });
  for (const malo of [0, -5, "", null, undefined, "abc", 100, 120, 99.999]) {
    assert.ok("error" in leerPrecioPropuesto(malo, 100), String(malo));
  }
});

test("responde quien no hizo la última propuesta, solo en una solicitud pendiente", () => {
  const base = { estado: "Pendiente", tipoOrigen: "Oferta", precioPropuesto: 80, propuestoPor: 7, rondas: 1 };
  assert.equal(impedimentoPropuesta(base, "aceptar", 9), null);
  assert.equal(impedimentoPropuesta(base, "rechazar", 9), null);
  assert.equal(impedimentoPropuesta(base, "contraofertar", 9), null);
  assert.match(impedimentoPropuesta(base, "aceptar", 7)!, /es tuya/);
  assert.match(impedimentoPropuesta({ ...base, precioPropuesto: null, propuestoPor: null }, "aceptar", 9)!, /No hay ninguna propuesta/);
  assert.match(impedimentoPropuesta({ ...base, estado: "EnProceso" }, "aceptar", 9)!, /pendiente/);
  assert.match(impedimentoPropuesta({ ...base, tipoOrigen: "Subasta" }, "aceptar", 9)!, /pendiente/);
});

test("como mucho 3 propuestas: con 3 ya no se contraoferta", () => {
  const tercera = { estado: "Pendiente", tipoOrigen: "Oferta", precioPropuesto: 85, propuestoPor: 7, rondas: MAX_RONDAS };
  assert.match(impedimentoPropuesta(tercera, "contraofertar", 9)!, /solo puedes aceptar o rechazar/);
  assert.equal(impedimentoPropuesta(tercera, "aceptar", 9), null);
  assert.equal(impedimentoPropuesta(tercera, "rechazar", 9), null);
  assert.equal(textoRonda(2), "ronda 2 de 3");
});
