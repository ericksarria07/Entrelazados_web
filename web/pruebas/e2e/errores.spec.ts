// ==========================================================================
// ERRORES DEL SERVIDOR EN /admin: el administrador ve los errores guardados (lib/errores.ts),
// la pila desplegable, los marca como resueltos y los encuentra en «Resueltos». Revisa con axe.
// ==========================================================================
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { cerrarBase, entrar, q } from "./ayudas";

test.describe.serial("Errores del servidor", () => {
  test.afterAll(cerrarBase);

  test("el administrador ve los errores y los marca como resueltos", async ({ browser }) => {
    const firma = `e2e-${Date.now()}`.padEnd(64, "0");
    await q(
      `INSERT INTO errores_servidor (firma, metodo, ruta, mensaje, pila, veces) VALUES ($1, 'GET', '/api/prueba-e2e', 'relation "prueba_e2e" does not exist', 'Error: relation "prueba_e2e" does not exist\n    at consulta (lib/prueba.ts:1:1)', 4)`,
      [firma]
    );
    try {
      const p = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
      await p.goto("/admin#errores");
      const seccion = p.locator("#errores");
      const error = seccion.locator("li", { hasText: "/api/prueba-e2e" });
      await expect(error).toBeVisible();
      await expect(error).toContainText("4 veces");
      await error.getByText("Ver dónde pasó").click();
      await expect(error.locator("pre")).toContainText("lib/prueba.ts");

      const { violations } = await new AxeBuilder({ page: p }).include("#errores").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      expect(violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => v.id)).toEqual([]);

      await error.getByRole("button", { name: "Marcar como resuelto" }).click();
      await expect(seccion.locator("li", { hasText: "/api/prueba-e2e" })).toHaveCount(0);
      await seccion.getByRole("button", { name: "Resueltos" }).click();
      await expect(seccion.locator("li", { hasText: "/api/prueba-e2e" })).toContainText("Resuelto el");
    } finally {
      await q(`DELETE FROM errores_servidor WHERE firma = $1`, [firma]);
    }
  });
});
