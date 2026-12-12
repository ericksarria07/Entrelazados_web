// ==========================================================================
// PRECIO POR VOLUMEN: el proveedor agrega precios por cantidad al publicar, el comprador los ve
// en la tarjeta y la ventana de compra aplica el que corresponde (ModalOferta.tsx, ModalCompra.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Precio por volumen", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let pc: Page;
  const titulo = `Badana por volumen ${sufijo()}`;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Mayorista", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Mayorista", 1);
    pp = await entrar(browser, proveedor);
    pc = await entrar(browser, comprador);
  });
  test.afterAll(async () => {
    await pp?.context().close();
    await pc?.context().close();
    // Otras pruebas (distancias en flujos.spec.ts) esperan no ver publicaciones cerca de Managua
    if (proveedor) {
      await q("DELETE FROM tratos_cerrados WHERE proveedor_id = $1", [proveedor.id]);
      await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    }
    await cerrarBase();
  });

  test("publicar con precios por cantidad: un escalón que no es más barato se avisa", async () => {
    await pp.goto("/mercado");
    await pp.click("#btn-publicar-modal");
    await pp.fill("#ofertaTitulo", titulo);
    await pp.fill("#ofertaPrecio", "100");
    await pp.fill("#ofertaUnidad", "por pie²");
    await pp.selectOption("#ofertaCategoria", { index: 1 });
    await pp.uncheck("#ofertaSubasta");
    await pp.click("#btnAgregarEscalon");
    await pp.fill("#escalonDesde-0", "10");
    await pp.fill("#escalonPrecio-0", "120");
    await pp.click("#btnGuardarOferta");
    await expect(pp.locator("#ofertaEscalones-error")).toContainText("más baratos que el precio normal");
    await expect(pp.locator("#ofertaEscalones")).toBeFocused();
    await pp.fill("#escalonPrecio-0", "90");
    await pp.click("#btnAgregarEscalon");
    await pp.fill("#escalonDesde-1", "50");
    await pp.fill("#escalonPrecio-1", "80");
    await pp.click("#btnGuardarOferta");
    await expect(pp.locator("#modalOferta")).toBeHidden({ timeout: 20_000 });
    const suya = pp.locator(".listing-card", { hasText: titulo });
    await expect(suya.locator(".listing-volumen li")).toHaveText([/^Desde 10: C\$ 90[.,]00$/, /^Desde 50: C\$ 80[.,]00$/]);
  });

  test("la ventana de compra aplica el precio de la cantidad pedida", async () => {
    await pc.goto("/mercado");
    const tarjeta = pc.locator(".listing-card", { hasText: titulo });
    await expect(tarjeta.locator(".listing-volumen li")).toHaveCount(2);
    await tarjeta.locator("[data-comprar]").click();
    await pc.fill("#compraCantidad", "5");
    await expect(pc.locator("#compraTotal")).toHaveText(/C\$ 500[.,]00/);
    await expect(pc.locator("#compraPrecioAplicado")).toHaveCount(0);
    await pc.fill("#compraCantidad", "60");
    await expect(pc.locator("#compraPrecioAplicado")).toContainText(/Precio por cantidad: C\$ 80[.,]00 c\/u/);
    await expect(pc.locator("#compraTotal")).toHaveText(/C\$ 4[.,]?800[.,]00/);
    await pc.click("#btnEnviarCompra");
    await expect(pc.locator("#modalCompra")).toContainText("Solicitud enviada");
    const [trato] = await q<{ precio_unitario: string; monto_total: string }>(
      `SELECT precio_unitario, monto_total FROM tratos_cerrados WHERE proveedor_id = $1 AND emprendedor_id = $2`,
      [proveedor.id, comprador.id]
    );
    expect(Number(trato.precio_unitario)).toBe(80);
    expect(Number(trato.monto_total)).toBe(4800);
  });

  test("editar: quitar un precio por cantidad", async () => {
    await pp.goto("/mercado");
    const suya = pp.locator(".listing-card", { hasText: titulo });
    await suya.getByRole("button", { name: /Editar/ }).click();
    await expect(pp.locator("#escalonDesde-1")).toHaveValue("50");
    await pp.click("#quitarEscalon-1");
    await pp.click("#btnGuardarOferta");
    await expect(pp.locator("#modalOferta")).toBeHidden({ timeout: 20_000 });
    await expect(suya.locator(".listing-volumen li")).toHaveText([/^Desde 10: C\$ 90[.,]00$/]);
  });
});
