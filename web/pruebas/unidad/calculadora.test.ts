// Calculadora de materiales (lib/calculadora-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  aComoSePide,
  aPorPar,
  cantidadEnOferta,
  consumosAGuardar,
  factorDeUnidad,
  leerAjustes,
  leerItems,
  MATERIALES,
  necesidades,
  PRODUCTOS,
  redondear,
  unidadComoSePide,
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
  // Solo valen ajustes de la tabla y entre 0 y 1000 (con 2 decimales)
  assert.deepEqual(
    leerAjustes({ "sandalia.cuero": 2, "sandalia.cierres": 3, "nada.cuero": 1, "botas.cuero": 5000, "botas.hilo": 8.456, "botas.toString": 1 }),
    { "sandalia.cuero": 2, "botas.hilo": 8.46 }
  );
});

test("en calzado se pide por zapato: se duplica, salvo suelas y plantillas (1 por zapato = 1 par por par)", () => {
  assert.equal(aPorPar("botas", "cuero", 2.3), 4.6);
  assert.equal(aPorPar("botas", "suela", 1), 1);
  assert.equal(aPorPar("botas", "ojalillos", 8), 16);
  assert.equal(aComoSePide("botas", "cuero", 5), 2.5);
  assert.equal(aComoSePide("botines", "cuero", 3.5), 1.75);
  assert.equal(aComoSePide("botas", "plantilla", 1), 1);
  assert.equal(unidadComoSePide("botas", "suela"), "unidad");
  assert.equal(unidadComoSePide("botas", "cuero"), "pie2");
  // Marroquinería: por pieza, sin cambios
  assert.equal(aPorPar("cartera", "cuero", 6), 6);
  assert.equal(aComoSePide("cartera", "hebillas", 4), 4);
  // Ida y vuelta para toda la tabla
  for (const [p, prod] of Object.entries(PRODUCTOS))
    for (const [m, v] of Object.entries(prod.consumo))
      assert.equal(aPorPar(p as "botas", m as "cuero", aComoSePide(p as "botas", m as "cuero", v as number)), v);
});

test("se guarda solo lo distinto del ejemplo, y se reemplazan los productos que vienen", () => {
  const { productos, filas } = consumosAGuardar({ "botas.cuero": 4.6, "botas.hilo": 8, "cartera.forro": 3 });
  assert.deepEqual(productos.sort(), ["botas", "cartera"]);
  assert.deepEqual(filas, [
    { producto: "botas", material: "cuero", cantidad: 4.6 },
    { producto: "cartera", material: "forro", cantidad: 3 },
  ]);
  assert.deepEqual(consumosAGuardar({}), { productos: [], filas: [] });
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
