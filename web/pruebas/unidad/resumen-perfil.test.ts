// Reglas del resumen de cada perfil en el dashboard (lib/resumen-perfil-reglas.ts)
import { test } from "node:test";
import assert from "node:assert/strict";
import { serieMontos, ticketPromedio } from "../../lib/resumen-perfil-reglas.ts";

test("ticket promedio: monto completado entre tratos completados, a dos decimales", () => {
  assert.equal(ticketPromedio(300, 3), 100);
  assert.equal(ticketPromedio(100, 3), 33.33);
  assert.equal(ticketPromedio(59.97, 1), 59.97);
});

test("ticket promedio: sin tratos completados es 0 (nunca divide entre 0)", () => {
  assert.equal(ticketPromedio(0, 0), 0);
  assert.equal(ticketPromedio(500, 0), 0);
  assert.equal(ticketPromedio(Number.NaN, 2), 0);
});

test("serie de montos: incluye los meses sin tratos, en 0, y en orden", () => {
  const serie = serieMontos(
    [
      { mes: "2026-12", completado: "120.50", enProceso: "0" },
      { mes: "2026-10", completado: 0, enProceso: 80 },
    ],
    ["2026-10", "2026-11", "2026-12"]
  );
  assert.deepEqual(serie, [
    { mes: "2026-10", completado: 0, enProceso: 80 },
    { mes: "2026-11", completado: 0, enProceso: 0 },
    { mes: "2026-12", completado: 120.5, enProceso: 0 },
  ]);
});

test("serie de montos: los meses fuera del periodo no se cuelan", () => {
  const serie = serieMontos([{ mes: "2025-01", completado: 999, enProceso: 999 }], ["2026-12"]);
  assert.deepEqual(serie, [{ mes: "2026-12", completado: 0, enProceso: 0 }]);
});
