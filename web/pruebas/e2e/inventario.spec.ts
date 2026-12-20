// ==========================================================================
// INVENTARIO DEL TALLER: el emprendedor anota sus suelas en «Mi inventario» del dashboard; la
// calculadora le dice que ya tiene suficiente y «Ya lo fabriqué» las descuenta. El correo de
// reponer material se apaga en Mi perfil.
// ==========================================================================
import { expect, test } from "@playwright/test";
import { cerrarBase, crearCuenta, entrar } from "./ayudas";

test.afterAll(async () => {
  await cerrarBase();
});

test("anotar el inventario, ver lo que falta en la calculadora y descontar lo fabricado", async ({ browser }) => {
  const yo = await crearCuenta("Emprendedor", "Taller Inventario", 1);
  const p = await entrar(browser, yo);
  await p.goto("/dashboard");
  const tarjeta = p.locator("#cardInventario");
  await expect(tarjeta.getByRole("heading", { name: "Mi inventario" })).toBeVisible();

  // 20 pares de suelas, avisarme bajo 30
  const suela = tarjeta.locator("[data-inventario='suela']");
  await suela.getByLabel("Suelas: cuánto tengo").fill("20");
  await suela.getByLabel("Suelas: avisarme cuando baje de").fill("30");
  await suela.getByRole("button", { name: "Guardar" }).click();
  await expect(suela).toContainText("bajo el mínimo");
  await expect(tarjeta).toContainText("1 material está bajo tu mínimo");

  // Calculadora: 10 pares de botas → de suelas ya tengo suficiente
  await p.goto("/calculadora");
  await p.locator("[data-item-cantidad='0']").fill("10");
  await p.getByRole("button", { name: "Calcular" }).click();
  await expect(p.locator("[data-inventario-material='suela']")).toContainText("Tenés 20 pares · ya tenés suficiente");
  await expect(p.locator("[data-inventario-material='cuero']")).toContainText("te faltan");

  // Ya lo fabriqué: pide confirmar y descuenta 10 pares
  await p.getByRole("button", { name: /Ya lo fabriqué/ }).click();
  await p.getByRole("button", { name: "Sí, descontar" }).click();
  await expect(p.getByText("Listo: lo restamos de tu inventario.")).toBeVisible();
  await expect(p.locator("[data-inventario-material='suela']")).toContainText("Tenés 10 pares");

  await p.goto("/dashboard");
  await expect(p.locator("[data-inventario='suela']").getByLabel("Suelas: cuánto tengo")).toHaveValue("10");
  await p.locator("#cardInventario summary").click();
  await expect(p.locator("#cardInventario .inv-movimientos")).toContainText("fabricado");
});

test("el emprendedor puede apagar el correo de reponer material", async ({ browser }) => {
  const yo = await crearCuenta("Emprendedor", "Taller Avisos", 1);
  const p = await entrar(browser, yo);
  await p.goto("/perfil");
  const casilla = p.getByLabel("Avisarme por correo cuando me toca reponer material");
  await expect(casilla).toBeChecked();
  await casilla.uncheck();
  await expect(p.getByText("Ya no te avisaremos por correo de reponer material")).toBeVisible();
  await p.reload();
  await expect(p.getByLabel("Avisarme por correo cuando me toca reponer material")).not.toBeChecked();
});
