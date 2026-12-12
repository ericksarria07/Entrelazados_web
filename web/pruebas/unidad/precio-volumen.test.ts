// Precio por volumen (lib/volumen-reglas.ts): validar los escalones y elegir el precio de una cantidad
import assert from "node:assert/strict";
import { test } from "node:test";
import { escalonesGuardados, leerEscalones, precioPorCantidad, textoEscalon } from "../../lib/volumen-reglas.ts";

const ok = (r: ReturnType<typeof leerEscalones>) => {
  assert.ok("escalones" in r, JSON.stringify(r));
  return r.escalones;
};

test("sin el campo se deja como estaba; vacío es sin escalones", () => {
  assert.equal(ok(leerEscalones(undefined, 500)), undefined);
  assert.deepEqual(ok(leerEscalones("", 500)), []);
  assert.deepEqual(ok(leerEscalones("[]", 500)), []);
  assert.deepEqual(ok(leerEscalones(null, 500)), []);
});

test("acepta texto JSON o lista, ordena por cantidad y redondea", () => {
  assert.deepEqual(ok(leerEscalones('[{"desde":"100","precio":"350"},{"desde":50,"precio":400.555}]', 500)), [
    { desde: 50, precio: 400.56 },
    { desde: 100, precio: 350 },
  ]);
  assert.deepEqual(ok(leerEscalones([{ desde: "12,5", precio: "450,5" }], 500)), [{ desde: 12.5, precio: 450.5 }]);
});

test("rechaza escalones que no tienen sentido", () => {
  const error = (v: unknown, base = 500) => assert.ok("error" in leerEscalones(v, base), JSON.stringify(v));
  error("no es json");
  error({ desde: 10, precio: 1 });
  error([{ desde: 10, precio: 400 }, { desde: 20, precio: 300 }, { desde: 30, precio: 200 }, { desde: 40, precio: 100 }]); // más de 3
  error([{ desde: 1, precio: 400 }]); // desde 1 es el precio normal
  error([{ desde: 0, precio: 400 }]);
  error([{ desde: 10, precio: 0 }]);
  error([{ desde: 10, precio: 500 }]); // no es más barato que el normal
  error([{ desde: 10, precio: 600 }]);
  error([{ desde: 10, precio: 400 }, { desde: 20, precio: 450 }]); // más caro al comprar más
  error([{ desde: 10, precio: 400 }, { desde: 20, precio: 400 }]);
  error([{ desde: 10, precio: 400 }, { desde: 10, precio: 300 }]); // cantidad repetida
  error([{ desde: 10.555, precio: 400 }]); // más de 2 decimales
});

test("el precio de una cantidad: el escalón más alto que alcanza", () => {
  const escalones = [
    { desde: 50, precio: 400 },
    { desde: 100, precio: 350 },
  ];
  assert.deepEqual(precioPorCantidad(500, escalones, 1), { precio: 500, escalon: null });
  assert.deepEqual(precioPorCantidad(500, escalones, 49.99), { precio: 500, escalon: null });
  assert.deepEqual(precioPorCantidad(500, escalones, 50), { precio: 400, escalon: escalones[0] });
  assert.deepEqual(precioPorCantidad(500, escalones, 99), { precio: 400, escalon: escalones[0] });
  assert.deepEqual(precioPorCantidad(500, escalones, 1000), { precio: 350, escalon: escalones[1] });
  assert.deepEqual(precioPorCantidad(500, [], 1000), { precio: 500, escalon: null });
});

test("lo guardado se limpia y se ordena", () => {
  assert.deepEqual(escalonesGuardados(null), []);
  assert.deepEqual(escalonesGuardados("x"), []);
  assert.deepEqual(escalonesGuardados([{ desde: "100", precio: "350.00" }, { desde: 50, precio: 400 }, { desde: 0, precio: 1 }]), [
    { desde: 50, precio: 400 },
    { desde: 100, precio: 350 },
  ]);
  assert.match(textoEscalon({ desde: 50, precio: 400 }), /^Desde 50: C\$ 400[.,]00$/);
});
