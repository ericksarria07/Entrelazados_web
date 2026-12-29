// ==========================================================================
// MERCADO: la primera página de ofertas viene con la página y el navegador no la repite; al volver con
// Atrás se ve lo último; las subastas se piden al abrir su pestaña.
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Mercado armado en el servidor", () => {
  let proveedor: Cuenta;
  let p: Page;
  let ofertaId: number;
  const pedidos: string[] = [];
  const titulo = `Badana rápida ${sufijo()}`;
  const nuevo = `Badana cambiada ${sufijo()}`;

  // Los favoritos se piden en cuanto la página arranca: si iba a pedir las ofertas, ya lo hizo
  async function abrirMercado() {
    const favoritos = p.waitForResponse((r) => new URL(r.url()).pathname === "/api/favoritos/ids");
    await p.goto("/mercado");
    await favoritos;
    await p.waitForTimeout(500);
  }

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Pieles Rápidas", 1);
    [{ oferta_id: ofertaId }] = await q<{ oferta_id: number }>(
      `INSERT INTO ofertas (proveedor_id, titulo_material, descripcion, categoria_id, precio, unidad_medida, distancia_simulada_km)
       VALUES ($1, $2, 'Para forro.', 1, 45, 'pie²', 0) RETURNING oferta_id`,
      [proveedor.id, titulo]
    );
    p = await entrar(browser, await crearCuenta("Emprendedor", "Taller Rápido", 1));
    p.on("request", (r) => {
      const { pathname } = new URL(r.url());
      if (/^\/api\/(ofertas|subastas|categorias)$/.test(pathname)) pedidos.push(pathname);
    });
  });
  test.afterAll(async () => {
    await p?.context().close();
    if (proveedor) await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    await cerrarBase();
  });

  test("las ofertas ya vienen con la página", async () => {
    await abrirMercado();
    await expect(p.locator(".listing-card", { hasText: titulo })).toBeVisible();
    expect(pedidos).toEqual([]);
  });

  test("al volver con Atrás se ve lo último", async () => {
    await p.locator(".listing-card", { hasText: titulo }).getByRole("link", { name: titulo }).click();
    await expect(p).toHaveURL(new RegExp(`/publicacion/${ofertaId}$`));
    await q("UPDATE ofertas SET titulo_material = $1 WHERE oferta_id = $2", [nuevo, ofertaId]);
    await p.goBack();
    await expect(p.locator(".listing-card", { hasText: nuevo })).toBeVisible();
  });

  test("las subastas se piden al abrir su pestaña", async () => {
    await abrirMercado();
    pedidos.length = 0;
    await p.getByRole("tab", { name: "Subastas Activas" }).click();
    await expect.poll(() => pedidos).toContain("/api/subastas");
    await expect(p.locator("#contenedor-subastas")).not.toContainText("Cargando");
  });

  test("el buscador sigue pidiendo la lista", async () => {
    await abrirMercado();
    pedidos.length = 0;
    await p.fill("#searchInput", nuevo);
    await p.click(".search-btn");
    await expect.poll(() => pedidos).toContain("/api/ofertas");
    await expect(p.locator(".listing-card")).toHaveCount(1);
  });
});
