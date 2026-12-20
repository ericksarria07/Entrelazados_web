// ==========================================================================
// NEGOCIAR EL PRECIO: el comprador propone al pedir (ModalCompra.tsx), el proveedor contraoferta
// desde el dashboard y el comprador acepta (dashboard/_componentes/MisTratos.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo, ventana } from "./ayudas";

test.describe.serial("Negociar el precio", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pc: Page;
  let pp: Page;
  const titulo = `Hebillas regateadas ${sufijo()}`;
  let ofertaId: number;
  let tratoId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Regateada", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Regateador", 1);
    const [{ categoria_id }] = await q<{ categoria_id: number }>(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    [{ oferta_id: ofertaId }] = await q<{ oferta_id: number }>(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km, cantidad_disponible)
       VALUES ($1, $2, $3, 50, 'por docena', 0, 20) RETURNING oferta_id`,
      [proveedor.id, titulo, categoria_id]
    );
    pc = await entrar(browser, comprador);
    pp = await entrar(browser, proveedor);
  });
  test.afterAll(async () => {
    await pc?.context().close();
    await pp?.context().close();
    if (proveedor) {
      await q("DELETE FROM tratos_cerrados WHERE proveedor_id = $1", [proveedor.id]);
      await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    }
    await cerrarBase();
  });

  test("el comprador propone otro precio al pedir", async () => {
    await pc.goto(`/mercado?oferta=${ofertaId}&comprar=1`);
    await expect(pc.locator("#modalCompra")).toContainText(titulo);
    await pc.fill("#compraCantidad", "4");
    await pc.click("#btnProponerPrecio");
    await pc.fill("#compraPropuesta", "60");
    await pc.click("#btnEnviarCompra");
    await expect(pc.locator("#compraError")).toHaveText(/menor que el de la publicación/);
    await pc.fill("#compraPropuesta", "40");
    await expect(pc.locator("#compraPropuestaAyuda")).toContainText(/C\$ 160[.,]00/);
    await pc.click("#btnEnviarCompra");
    await expect(pc.locator("#modalCompra")).toContainText("Solicitud enviada");
    [{ trato_id: tratoId }] = await q<{ trato_id: number }>(`SELECT trato_id FROM tratos_cerrados WHERE origen_id = $1`, [ofertaId]);
  });

  test("el proveedor no la acepta a ciegas: contraoferta", async () => {
    await pp.goto("/dashboard");
    const trato = pp.locator(`[data-trato="${tratoId}"]`);
    await expect(trato.locator(`[data-propuesta="${tratoId}"]`)).toContainText(/Propone C\$ 40[.,]00 c\/u en vez de C\$ 50[.,]00 \(ronda 1 de 3\)/);
    await expect(trato.getByRole("button", { name: "Aceptar solicitud" })).toHaveCount(0);
    await trato.locator(`[data-contraofertar="${tratoId}"]`).click();
    await ventana(pp).getByLabel("Tu precio por unidad (C$)").fill("45");
    await ventana(pp).getByRole("button", { name: "Enviar propuesta" }).click();
    await expect(pp.locator(".aviso", { hasText: "Propusiste" })).toBeVisible();
    await expect(trato.locator(`[data-propuesta="${tratoId}"]`)).toContainText(/Propusiste C\$ 45[.,]00 c\/u: esperando respuesta \(ronda 2 de 3\)/);
  });

  test("el comprador acepta y el trato queda en proceso con el precio nuevo", async () => {
    await pc.goto("/dashboard");
    const trato = pc.locator(`[data-trato="${tratoId}"]`);
    await expect(trato.locator(`[data-propuesta="${tratoId}"]`)).toContainText(/Te propone C\$ 45[.,]00 c\/u/);
    await trato.locator(`[data-aceptar-precio="${tratoId}"]`).click();
    await expect(ventana(pc)).toContainText(/total C\$ 180[.,]00/);
    await ventana(pc).getByRole("button", { name: "Aceptar precio" }).click();
    await expect(pc.locator(".aviso", { hasText: "Aceptaste" })).toBeVisible();
    await expect(trato).toContainText("En proceso");
    await expect(trato.locator(".trato-monto")).toHaveText(/C\$ 180[.,]00/);
    const [o] = await q<{ cantidad_disponible: string }>(`SELECT cantidad_disponible FROM ofertas WHERE oferta_id = $1`, [ofertaId]);
    expect(Number(o.cantidad_disponible)).toBe(16);
  });
});
