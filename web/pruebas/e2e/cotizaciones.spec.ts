// ==========================================================================
// PEDIDOS DE COTIZACIÓN: el emprendedor pide desde la pestaña Pedidos del Mercado, el proveedor de
// esa categoría recibe el aviso y cotiza, y el emprendedor ve la cotización (mercado/_componentes/Pedidos.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Pedidos de cotización", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pc: Page;
  let pp: Page;
  const titulo = `Suela crepé ${sufijo()}`;
  let categoria: { id: number; nombre: string };
  let pedidoId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Cotizadora", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Cotizador", 1);
    const [c] = await q<{ id: number; nombre: string }>(
      `SELECT categoria_id AS id, nombre_categoria AS nombre FROM categorias_materiales ORDER BY categoria_id LIMIT 1`
    );
    categoria = c;
    // Publica en esa categoría: así le llega el aviso del pedido
    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       VALUES ($1, 'Suelas varias', $2, 30, 'por par', 0)`,
      [proveedor.id, categoria.id]
    );
    pc = await entrar(browser, comprador);
    pp = await entrar(browser, proveedor);
  });
  test.afterAll(async () => {
    await pc?.context().close();
    await pp?.context().close();
    if (comprador) await q("DELETE FROM pedidos_cotizacion WHERE emprendedor_id = $1", [comprador.id]);
    if (proveedor) await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    await cerrarBase();
  });

  test("el emprendedor pide una cotización", async () => {
    await pc.goto("/mercado#tab-pedidos");
    await pc.reload();
    await expect(pc.locator("#tab-pedidos")).toBeVisible();
    await expect(pc.locator("#lista-pedidos")).toContainText("Todavía no has pedido ninguna cotización");
    await pc.click("#btnPedirCotizacion");
    const modal = pc.locator("#modalPedido");
    await expect(modal).toBeVisible();
    await pc.click("#btnEnviarPedido");
    await expect(pc.locator("#pedidoTitulo")).toBeFocused();
    await pc.fill("#pedidoTitulo", titulo);
    await pc.selectOption("#pedidoCategoria", String(categoria.id));
    await pc.fill("#pedidoCantidad", "12");
    await pc.fill("#pedidoUnidad", "par");
    await pc.fill("#pedidoPrecioMaximo", "50");
    await pc.selectOption("#pedidoDias", "3");
    await pc.fill("#pedidoDescripcion", "Talla 38 a 42");
    await pc.click("#btnEnviarPedido");
    await expect(pc.locator(".aviso", { hasText: "les avisamos a los proveedores" })).toBeVisible();
    await expect(modal).toHaveCount(0);
    const tarjeta = pc.locator(".pedido-card", { hasText: titulo });
    await expect(tarjeta).toContainText("Abierto");
    await expect(tarjeta).toContainText("Todavía no hay cotizaciones");
    [{ pedido_id: pedidoId }] = await q<{ pedido_id: number }>(`SELECT pedido_id FROM pedidos_cotizacion WHERE titulo = $1`, [titulo]);
  });

  test("el proveedor recibe el aviso y cotiza", async () => {
    await expect
      .poll(async () => (await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'PedidoNuevo' AND referencia_id = $2`, [proveedor.id, pedidoId])).length)
      .toBe(1);
    await pp.goto("/mercado#tab-pedidos");
    await pp.reload();
    const tarjeta = pp.locator(`.pedido-card[data-pedido="${pedidoId}"]`);
    await expect(tarjeta).toContainText("Taller Cotizador");
    await expect(tarjeta).toContainText("sin cotizaciones");
    await tarjeta.locator(`[data-cotizar="${pedidoId}"]`).click();
    await expect(pp.locator("#modalCotizar")).toBeVisible();
    await pp.fill("#cotizarPrecio", "60");
    await pp.click("#btnEnviarCotizacion");
    await expect(pp.locator("#cotizarPrecio-error")).toContainText("como máximo");
    await pp.fill("#cotizarPrecio", "45");
    await expect(pp.locator("#cotizarTotal")).toHaveText(/C\$ 540[.,]00/);
    await pp.fill("#cotizarNota", "Entrego en 2 días");
    await pp.click("#btnEnviarCotizacion");
    await expect(pp.locator(".aviso", { hasText: "Enviamos tu cotización" })).toBeVisible();
    await expect(tarjeta.locator(`[data-mi-cotizacion="${pedidoId}"]`)).toContainText(/Tu precio: C\$ 45[.,]00 c\/u/);
    await expect(tarjeta.locator(`[data-cotizar="${pedidoId}"]`)).toHaveText(/Cambiar mi precio/);
  });

  test("el emprendedor ve la cotización y cancela el pedido", async () => {
    await pc.reload();
    const tarjeta = pc.locator(`.pedido-card[data-pedido="${pedidoId}"]`);
    await expect(tarjeta).toContainText("1 cotización");
    await expect(tarjeta.locator(".lista-cotizaciones li")).toContainText("Curtiembre Cotizadora");
    await expect(tarjeta.locator(".lista-cotizaciones li")).toContainText(/C\$ 45[.,]00 c\/u/);
    await expect(tarjeta.locator(".lista-cotizaciones li")).toContainText("Entrego en 2 días");
    await tarjeta.locator(`[data-cancelar-pedido="${pedidoId}"]`).click();
    await pc.locator("dialog.ventana-aviso").getByRole("button", { name: "Cancelar pedido" }).click();
    await expect(tarjeta).toContainText("Cancelado");
    await expect(tarjeta.locator(`[data-cancelar-pedido="${pedidoId}"]`)).toHaveCount(0);
  });
});
