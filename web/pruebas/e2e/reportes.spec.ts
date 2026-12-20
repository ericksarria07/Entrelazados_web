// ==========================================================================
// REPORTES: el botón «Excel» genera un .xlsx de verdad con la versión de ExcelJS para el
// navegador (lib/cliente/excel.ts carga exceljs/dist/exceljs.min.js).
// ==========================================================================
import { expect, test } from "@playwright/test";
import { cerrarBase, crearCuenta, entrar } from "./ayudas";

test.afterAll(async () => {
  await cerrarBase();
});

test("Excel de reportes: descarga un .xlsx válido", async ({ browser }) => {
  const yo = await crearCuenta("Proveedor", "Curtiembre Reportes", 1);
  const p = await entrar(browser, yo);
  await p.goto("/reportes");
  const boton = p.locator("#btnExcel");
  await expect(boton).toBeEnabled({ timeout: 20_000 });
  const [archivo] = await Promise.all([p.waitForEvent("download"), boton.click()]);
  expect(archivo.suggestedFilename()).toMatch(/\.xlsx$/);
  const ruta = await archivo.path();
  const { readFile } = await import("node:fs/promises");
  const bytes = await readFile(ruta);
  // Un .xlsx es un zip: empieza con "PK" y no está vacío
  expect(bytes.subarray(0, 2).toString()).toBe("PK");
  expect(bytes.length).toBeGreaterThan(1000);
  await p.context().close();
});
