// Pedidos de cotización (lib/cotizaciones-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { DIAS_PEDIDO, aceptaCotizaciones, fechaLimite, impedimentoEleccion, validarCotizacion, validarPedido } from "../../lib/cotizaciones-reglas.ts";
import { loteDelTrato } from "../../lib/tratos-estados.ts";

const bueno = { titulo: " Cuero napa negro ", categoriaId: 3, cantidad: "40,5", unidad: "pie²", precioMaximo: "", dias: 7, descripcion: "  " };

test("pedido válido: limpia los textos, acepta la coma y deja vacío lo opcional", () => {
  assert.deepEqual(validarPedido(bueno), {
    titulo: "Cuero napa negro",
    descripcion: null,
    categoriaId: 3,
    cantidad: 40.5,
    unidad: "pie²",
    precioMaximo: null,
    dias: 7,
  });
  const r = validarPedido({ ...bueno, precioMaximo: "120,50", dias: undefined });
  assert.ok(!("error" in r));
  assert.equal(r.precioMaximo, 120.5);
  assert.equal(r.dias, DIAS_PEDIDO.porDefecto);
});

test("pedido inválido: dice qué campo falla", () => {
  const casos: [Record<string, unknown>, string][] = [
    [{ titulo: "" }, "titulo"],
    [{ titulo: "x".repeat(121) }, "titulo"],
    [{ categoriaId: "abc" }, "categoriaId"],
    [{ cantidad: 0 }, "cantidad"],
    [{ cantidad: "1.234" }, "cantidad"],
    [{ unidad: "" }, "unidad"],
    [{ unidad: "u".repeat(31) }, "unidad"],
    [{ precioMaximo: -5 }, "precioMaximo"],
    [{ dias: 0 }, "dias"],
    [{ dias: 31 }, "dias"],
    [{ dias: 2.5 }, "dias"],
    [{ descripcion: "d".repeat(1001) }, "descripcion"],
  ];
  for (const [cambio, campo] of casos) {
    const r = validarPedido({ ...bueno, ...cambio });
    assert.ok("error" in r && r.campo === campo, `${JSON.stringify(cambio)} → ${JSON.stringify(r)}`);
  }
});

test("cotización: precio mayor que 0 y no más que el máximo del pedido", () => {
  assert.deepEqual(validarCotizacion({ precio: "95,5", nota: " Entrego el lunes " }, 100), { precio: 95.5, nota: "Entrego el lunes" });
  assert.deepEqual(validarCotizacion({ precio: 100 }, 100), { precio: 100, nota: null });
  assert.deepEqual(validarCotizacion({ precio: 5000 }, null), { precio: 5000, nota: null });
  for (const malo of [undefined, "", 0, -1, "abc"]) {
    const r = validarCotizacion({ precio: malo }, null);
    assert.ok("error" in r && r.campo === "precio", String(malo));
  }
  const caro = validarCotizacion({ precio: 100.01 }, 100);
  assert.ok("error" in caro && /como máximo/.test(caro.error));
  const larga = validarCotizacion({ precio: 10, nota: "n".repeat(301) }, null);
  assert.ok("error" in larga && larga.campo === "nota");
});

test("solo se cotiza un pedido abierto y sin vencer", () => {
  const ahora = new Date("2026-12-14T12:00:00Z");
  const vence = fechaLimite(1, ahora);
  assert.equal(vence.toISOString(), "2026-12-15T12:00:00.000Z");
  assert.equal(aceptaCotizaciones({ estado: "Abierto", fechaLimite: vence }, ahora), true);
  assert.equal(aceptaCotizaciones({ estado: "Abierto", fechaLimite: ahora }, ahora), false);
  for (const estado of ["Cerrado", "Cancelado", "Elegido"]) assert.equal(aceptaCotizaciones({ estado, fechaLimite: vence }, ahora), false);
});

test("elegir: abierto o vencido sí; cancelado o ya elegido no", () => {
  assert.equal(impedimentoEleccion("Abierto"), null);
  assert.equal(impedimentoEleccion("Cerrado"), null);
  assert.match(impedimentoEleccion("Cancelado")!, /Cancelaste/);
  assert.match(impedimentoEleccion("Elegido")!, /Ya elegiste/);
  assert.ok(impedimentoEleccion("Otro"));
});

test("el trato de una cotización se muestra con el nombre del material", () => {
  assert.equal(loteDelTrato("Cotización: Cuero napa negro"), "Cuero napa negro");
});
