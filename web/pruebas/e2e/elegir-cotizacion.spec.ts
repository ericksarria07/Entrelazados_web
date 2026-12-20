// ==========================================================================
// ELEGIR UNA COTIZACIÓN: desde la pestaña Pedidos, quien pidió elige y el trato aparece en proceso en
// Mis compras y en las ventas del proveedor (Pedidos.tsx, MisTratos.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo, ventana } from "./ayudas";

test.describe.serial("Elegir una cotización", () => {
  let proveedor: Cuenta;
  let otro: Cuenta;
  let comprador: Cuenta;
  let pc: Page;
  let pp: Page;
  const titulo = `Plantillas de látex ${sufijo()}`;
  let pedidoId: number;
  let cotizacionId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Ganadora", 1);
    otro = await crearCuenta("Proveedor", "Curtiembre Cara", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Que Decide", 1);
    const [{ categoria_id }] = await q<{ categoria_id: number }>(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    [{ pedido_id: pedidoId }] = await q<{ pedido_id: number }>(
      `INSERT INTO pedidos_cotizacion (emprendedor_id, titulo, categoria_id, cantidad, unidad, fecha_limite)
       VALUES ($1, $2, $3, 10, 'par', now() + interval '3 days') RETURNING pedido_id`,
      [comprador.id, titulo, categoria_id]
    );
    [{ cotizacion_id: cotizacionId }] = await q<{ cotizacion_id: number }>(
      `INSERT INTO cotizaciones (pedido_id, proveedor_id, precio_unitario, nota) VALUES ($1, $2, 22, 'Listas mañana') RETURNING cotizacion_id`,
      [pedidoId, proveedor.id]
    );
    await q(`INSERT INTO cotizaciones (pedido_id, proveedor_id, precio_unitario) VALUES ($1, $2, 30)`, [pedidoId, otro.id]);
    pc = await entrar(browser, comprador);
    pp = await entrar(browser, proveedor);
  });
  test.afterAll(async () => {
    await pc?.context().close();
    await pp?.context().close();
    if (comprador) {
      await q("DELETE FROM tratos_cerrados WHERE emprendedor_id = $1", [comprador.id]);
      await q("DELETE FROM pedidos_cotizacion WHERE emprendedor_id = $1", [comprador.id]);
    }
    await cerrarBase();
  });

  test("elige la más barata y el trato queda en proceso", async () => {
    await pc.goto("/mercado#tab-pedidos");
    await pc.reload();
    const tarjeta = pc.locator(`.pedido-card[data-pedido="${pedidoId}"]`);
    await expect(tarjeta).toContainText("2 cotizaciones, de la más barata a la más cara");
    await expect(tarjeta.locator(".lista-cotizaciones li").first()).toContainText("Curtiembre Ganadora");
    await tarjeta.locator(`[data-elegir="${cotizacionId}"]`).click();
    await expect(ventana(pc)).toContainText(/total C\$ 220[.,]00/);
    await ventana(pc).getByRole("button", { name: "Elegir esta" }).click();
    await expect(pc.locator(".aviso", { hasText: "Elegiste la cotización" })).toBeVisible();
    await expect(tarjeta).toContainText("Elegido");
    await expect(tarjeta.locator(`[data-cotizacion="${cotizacionId}"]`)).toContainText("Elegida");
    await expect(tarjeta.locator("[data-elegir]")).toHaveCount(0);

    await tarjeta.locator("[data-ver-trato]").click();
    await expect(pc).toHaveURL(/\/dashboard/);
    const trato = pc.locator("#misTratos .trato", { hasText: titulo });
    await expect(trato).toContainText("Pedido de cotización");
    await expect(trato).toContainText("En proceso");
    await expect(trato.locator(".trato-monto")).toHaveText(/C\$ 220[.,]00/);
  });

  test("el proveedor lo ve en sus ventas", async () => {
    await pp.goto("/dashboard");
    const trato = pp.locator("#misTratos .trato", { hasText: titulo });
    await expect(trato).toContainText("Pedido de cotización");
    await expect(trato).toContainText("Taller Que Decide");
    await expect(trato.getByRole("button", { name: "Marcar completado" })).toBeVisible();
  });
});
