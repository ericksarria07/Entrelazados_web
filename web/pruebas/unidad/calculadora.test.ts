// Calculadora de materiales (lib/calculadora-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cantidadEnOferta,
  factorDeUnidad,
  leerAjustes,
  leerItems,
  MATERIALES,
  necesidades,
  PRODUCTOS,
  redondear,
} from "../../lib/calculadora-reglas.ts";

test("50 pares de botas: cuero con 15 % de desperdicio, suelas exactas, hilo y pegamento redondeados", () => {
  const n = necesidades([{ producto: "botas", cantidad: 50 }]);
  const de = (m: string) => n.find((x) => x.material === m)!.cantidad;
  assert.equal(de("cuero"), 287.5); // 5 × 50 × 1.15
  assert.equal(de("forro"), 172.5); // 3 × 50 × 1.15
  assert.equal(de("suela"), 50);
  assert.equal(de("hilo"), 440); // 8 × 50 × 1.10
  assert.equal(de("pegamento"), 3300); // 60 × 50 × 1.10
  assert.equal(de("ojalillos"), 840); // 16 × 50 × 1.05
  // Las botas no llevan cierres ni hebillas
  assert.equal(n.some((x) => x.material === "cierres" || x.material === "hebillas"), false);
});

test("varios productos se suman y salen en el orden de la tabla de materiales", () => {
  const n = necesidades([
    { producto: "cartera", cantidad: 10 },
    { producto: "cinturon", cantidad: 20 },
  ]);
  assert.deepEqual(n.map((x) => x.material), Object.keys(MATERIALES).filter((m) => n.some((x) => x.material === m)));
  assert.equal(n.find((x) => x.material === "cuero")!.cantidad, redondear((6 * 10 + 1.2 * 20) * 1.15, "pie2"));
  assert.equal(n.find((x) => x.material === "hebillas")!.cantidad, Math.ceil((4 * 10 + 1 * 20) * 1.05));
});

test("los ajustes del taller cambian el consumo por unidad", () => {
  const n = necesidades([{ producto: "sandalia", cantidad: 10 }], { "sandalia.cuero": 2 });
  assert.equal(n.find((x) => x.material === "cuero")!.cantidad, 23); // 2 × 10 × 1.15
  // Solo valen ajustes de la tabla y entre 0 y 100
  assert.deepEqual(leerAjustes({ "sandalia.cuero": 2, "sandalia.cierres": 3, "nada.cuero": 1, "botas.cuero": 500 }), { "sandalia.cuero": 2 });
});

test("leerItems junta repetidos y rechaza productos o cantidades inválidas", () => {
  assert.deepEqual(leerItems([{ producto: "botas", cantidad: 10 }, { producto: "botas", cantidad: 5 }]), { items: [{ producto: "botas", cantidad: 15 }] });
  assert.ok("error" in leerItems([]));
  assert.ok("error" in leerItems([{ producto: "naves", cantidad: 1 }]));
  assert.ok("error" in leerItems([{ producto: "botas", cantidad: 0 }]));
  assert.ok("error" in leerItems([{ producto: "botas", cantidad: 2.5 }]));
  assert.ok("error" in leerItems([{ producto: "toString", cantidad: 1 }]));
});

test("redondeo: pie² de a medio, gramos de a 10 y lo demás entero, siempre hacia arriba", () => {
  assert.equal(redondear(10.01, "pie2"), 10.5);
  assert.equal(redondear(10, "pie2"), 10);
  assert.equal(redondear(31, "g"), 40);
  assert.equal(redondear(3.2, "par"), 4);
});

test("unidades: se comparan pie², pares, docenas, kilos y m²; un carrete no", () => {
  assert.equal(factorDeUnidad("pie2", "Pie cuadrado"), 1);
  assert.equal(factorDeUnidad("pie2", "por pie²"), 1);
  assert.equal(factorDeUnidad("par", "por docena"), 1 / 12);
  assert.equal(factorDeUnidad("g", "kg"), 1 / 1000);
  assert.ok(Math.abs(factorDeUnidad("pie2", "metro cuadrado")! - 0.0929) < 0.001);
  assert.equal(factorDeUnidad("m", "Carrete"), null);
  assert.equal(factorDeUnidad("unidad", "Unidad"), 1);
  assert.equal(cantidadEnOferta(50, 1 / 12), 4.17);
});

test("cada producto usa solo materiales de la tabla y tiene cuero", () => {
  for (const p of Object.values(PRODUCTOS)) {
    assert.ok(Object.keys(p.consumo).every((m) => m in MATERIALES));
    assert.ok((p.consumo as Record<string, number>).cuero > 0);
  }
});
