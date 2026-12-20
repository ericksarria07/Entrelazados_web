// ==========================================================================
// AVISO DE COOKIES (componentes/AvisoCookies.tsx): sale la primera vez, lleva a la política de
// privacidad y no vuelve después de «Entendido». Las demás pruebas lo dan por leído
// (storageState en playwright.config.ts); aquí se empieza sin nada guardado.
// ==========================================================================
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("el aviso de cookies sale una vez, explica y no vuelve", async ({ page }) => {
  await page.goto("/");
  const aviso = page.getByRole("region", { name: "Aviso de cookies" });
  await expect(aviso).toBeVisible();
  await expect(aviso).toContainText("No usamos cookies de publicidad ni de seguimiento");
  const { violations } = await new AxeBuilder({ page }).include("#aviso-cookies").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);

  await aviso.getByRole("link", { name: "Más detalles" }).click();
  await expect(page).toHaveURL(/\/privacidad#cookies$/);
  await expect(page.locator("#cookies")).toBeVisible();
  await expect(page.getByRole("region", { name: "Aviso de cookies" })).toBeVisible();

  await page.click("#btn-cookies-entendido");
  await expect(page.getByRole("region", { name: "Aviso de cookies" })).toHaveCount(0);
  await page.goto("/login");
  await expect(page.locator("#login-email")).toBeVisible();
  await expect(page.getByRole("region", { name: "Aviso de cookies" })).toHaveCount(0);
});
