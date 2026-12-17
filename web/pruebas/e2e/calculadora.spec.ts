// ==========================================================================
// CALCULADORA DE MATERIALES: un emprendedor elige botas y cantidad, calcula y ve los materiales con
// las publicaciones del mercado; «Solicitar compra» lleva al Mercado con la ventana de compra.
// ==========================================================================
import { expect, test } from "@playwright/test";
import { cerrarBase, crearCuenta, entrar, q } from "./ayudas";

const TITULO = "Cuero para la calculadora E2E";

test.describe.serial("Calculadora de materiales", () => {
  test.afterAll(async () => {
    await q(`DELETE FROM ofertas WHERE titulo_material = $1`, [TITULO]);
    await cerrarBase();
  });

  test("sin sesión calcula y pide iniciar sesión para comprar", async ({ page }) => {
    await page.goto("/calculadora");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calculadora de materiales");
    await page.locator("[data-item-cantidad='0']").fill("10");
    await page.getByRole("button", { name: "Calcular" }).click();
    await expect(page.locator("#titulo-resultado")).toHaveText("Necesitás aprox.");
    await expect(page.locator("[data-material='cuero']")).toContainText("Cuero para el corte");
    await expect(page.locator("[data-material='suela']")).toContainText("10 pares");
  });

  test("con sesión de emprendedor lleva a la compra con la cantidad calculada", async ({ browser }) => {
    const proveedor = await crearCuenta("Proveedor", "Curtiembre Calculadora", 1);
    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       SELECT $1, $2, categoria_id, 55, 'por pie²', 0 FROM categorias_materiales WHERE nombre_categoria ILIKE 'Cuero Bovino%' LIMIT 1`,
      [proveedor.id, TITULO]
    );
    const yo = await crearCuenta("Emprendedor", "Taller Calculadora", 1);
    const p = await entrar(browser, yo);
    await p.goto("/mercado");
    await p.locator("#btn-calculadora").click();
    await expect(p).toHaveURL(/\/calculadora$/);
    await p.locator("[data-item-cantidad='0']").fill("10");
    await p.getByRole("button", { name: "Calcular" }).click();
    const cuero = p.locator("[data-material='cuero']");
    await expect(cuero).toContainText(TITULO);
    const comprar = cuero.locator("li", { hasText: TITULO }).getByRole("link", { name: "Solicitar compra" });
    await expect(comprar).toHaveAttribute("href", /\/mercado\?oferta=\d+&comprar=1&cantidad=57\.5$/);
  });
});
