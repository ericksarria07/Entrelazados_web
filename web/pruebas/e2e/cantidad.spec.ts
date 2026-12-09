// ==========================================================================
// CANTIDAD DISPONIBLE Y AGOTADAS: el proveedor indica cuánto tiene, el comprador lo ve al
// pedir, y al marcarla como agotada ya no se puede pedir (mercado/_componentes/Comunes.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Cantidad disponible", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let pc: Page;
  const titulo = `Plantilla contada ${sufijo()}`;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Contada", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Contado", 1);
    pp = await entrar(browser, proveedor);
    pc = await entrar(browser, comprador);
  });
  test.afterAll(async () => {
    await pp?.context().close();
    await pc?.context().close();
    // Otras pruebas (distancias en flujos.spec.ts) esperan no ver publicaciones cerca de Managua
    if (proveedor) await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    await cerrarBase();
  });

  test("publicar con cantidad, verla al pedir y marcarla como agotada", async () => {
    await pp.goto("/mercado");
    await pp.click("#btn-publicar-modal");
    await pp.fill("#ofertaTitulo", titulo);
    await pp.fill("#ofertaPrecio", "15");
    await pp.fill("#ofertaUnidad", "por par");
    await pp.selectOption("#ofertaCategoria", { index: 1 });
    await pp.fill("#ofertaCantidad", "muchas");
    await pp.uncheck("#ofertaSubasta");
    await pp.click("#btnGuardarOferta");
    await expect(pp.locator("#ofertaCantidad")).toBeFocused();
    await expect(pp.locator("#ofertaCantidad-error")).toBeVisible();
    await pp.fill("#ofertaCantidad", "3");
    await pp.click("#btnGuardarOferta");
    await expect(pp.locator("#modalOferta")).toBeHidden({ timeout: 20_000 });
    const suya = pp.locator(".listing-card", { hasText: titulo });
    await expect(suya.locator(".listing-quedan")).toHaveText("Quedan 3");

    await pc.goto("/mercado");
    const tarjeta = pc.locator(".listing-card", { hasText: titulo });
    await tarjeta.locator("[data-comprar]").click();
    await expect(pc.locator("#compraQuedan")).toHaveText("Quedan 3");
    await pc.fill("#compraCantidad", "5");
    await pc.click("#btnEnviarCompra");
    await expect(pc.locator("#compraError")).toContainText("Solo quedan 3");
    await pc.keyboard.press("Escape");

    await suya.locator("[data-agotada]").click();
    await expect(pp.locator(".aviso", { hasText: "Marcaste la publicación como agotada" })).toBeVisible();
    await expect(suya.locator(".badge-agotada")).toHaveText("Agotado");
    await expect(suya.locator("[data-agotada]")).toContainText("Volver a vender");
    await pc.reload();
    await expect(tarjeta.locator(".badge-agotada")).toBeVisible();
    await expect(tarjeta.locator("[data-comprar]")).toHaveCount(0);
  });
});
