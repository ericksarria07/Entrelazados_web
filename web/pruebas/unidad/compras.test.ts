// Reglas de la compra directa: cantidad, total, quién puede aceptar y la subasta opcional
import assert from "node:assert/strict";
import { test } from "node:test";
import { leerCantidad, textoCantidad, totalCompra } from "../../lib/compras-reglas.ts";
import { quiereSubasta } from "../../lib/ofertas-reglas.ts";
import { impedimentoCompra } from "../../lib/tratos-estados.ts";

test("leerCantidad acepta enteros y hasta 2 decimales, con punto o coma", () => {
  assert.equal(leerCantidad(3), 3);
  assert.equal(leerCantidad(" 2,5 "), 2.5);
  assert.equal(leerCantidad("0.25"), 0.25);
  assert.equal(leerCantidad(100000), 100000);
});

test("leerCantidad rechaza lo demás", () => {
  for (const v of [0, -1, "", "abc", "1e3", "0x10", 1.234, 100001, NaN, Infinity, null, undefined, [2], {}, true]) {
    assert.equal(leerCantidad(v), null, String(v));
  }
});

test("totalCompra no arrastra errores de decimales", () => {
  assert.equal(totalCompra(0.1, 3), 0.3);
  assert.equal(totalCompra(19.99, 3), 59.97);
  assert.equal(totalCompra(125.5, 2.5), 313.75);
  assert.equal(totalCompra(1.15, 0.5), 0.58);
});

test("textoCantidad muestra la unidad si la hay", () => {
  assert.equal(textoCantidad(3, "por par"), "3 (por par)");
  assert.equal(textoCantidad(2.5, null), "2.5");
});

test("Una solicitud pendiente solo la acepta el proveedor, y nadie la completa sin aceptarla", () => {
  assert.equal(impedimentoCompra("Pendiente", "EnProceso", true), null);
  assert.match(impedimentoCompra("Pendiente", "EnProceso", false) ?? "", /todavía no acepta/);
  assert.match(impedimentoCompra("Pendiente", "Completado", false) ?? "", /todavía no acepta/);
  assert.match(impedimentoCompra("Pendiente", "Completado", true) ?? "", /Acepta primero/);
  for (const soyProveedor of [true, false]) {
    assert.equal(impedimentoCompra("Pendiente", "Cancelado", soyProveedor), null);
    assert.equal(impedimentoCompra("EnProceso", "Completado", soyProveedor), null);
  }
});

test("Al publicar se abre la subasta salvo que se pida que no", () => {
  for (const v of [undefined, true, "true", ""]) assert.equal(quiereSubasta(v), true, String(v));
  for (const v of [false, "false"]) assert.equal(quiereSubasta(v), false, String(v));
});

test("leerDisponible: vacía es sin indicar, sin el campo no cambia y acepta de 0 a 100.000", async () => {
  const { leerDisponible } = await import("../../lib/compras-reglas.ts");
  assert.deepEqual(leerDisponible(undefined), { disponible: undefined });
  assert.deepEqual(leerDisponible("  "), { disponible: null });
  assert.deepEqual(leerDisponible("0"), { disponible: 0 });
  assert.deepEqual(leerDisponible("12,5"), { disponible: 12.5 });
  assert.deepEqual(leerDisponible(100000), { disponible: 100000 });
  assert.deepEqual(leerDisponible(null), { disponible: null });
  for (const malo of ["-1", "abc", "1.234", "100001"]) assert.ok("error" in leerDisponible(malo), String(malo));
});

test("una publicación está agotada si se marcó o si le queda 0; sin cantidad no", async () => {
  const { disponibilidad, estaAgotada } = await import("../../lib/compras-reglas.ts");
  assert.equal(estaAgotada({ agotada: true, disponible: 5 }), true);
  assert.equal(estaAgotada({ agotada: false, disponible: 0 }), true);
  assert.equal(estaAgotada({ agotada: false, disponible: null }), false);
  assert.deepEqual(disponibilidad({ CantidadDisponible: "3.50", Agotada: false }), { CantidadDisponible: 3.5, Agotada: false });
  assert.deepEqual(disponibilidad({ CantidadDisponible: null, Agotada: true }), { CantidadDisponible: null, Agotada: true });
});
