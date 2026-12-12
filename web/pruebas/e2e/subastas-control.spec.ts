// ==========================================================================
// MANEJAR SUBASTAS APARTE: crear con precio mínimo, editar la duración y el mínimo, cancelar sin
// pujas, y lo que ve quien puja (mercado/_componentes/ModalSubasta.tsx, ModalEditarSubasta.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo, ventana } from "./ayudas";

// goto a la misma dirección con #tab-auctions no recarga (es un salto dentro de la página): se recarga a mano
async function abrirSubastas(p: Page) {
  await p.goto("/mercado#tab-auctions");
  await p.reload();
}

test.describe.serial("Manejar subastas aparte", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let pc: Page;
  const lote = `Gamuza de control ${sufijo()}`;
  let subastaId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Subastas", 2);
    comprador = await crearCuenta("Emprendedor", "Taller Postor", 1);
    pp = await entrar(browser, proveedor);
    pc = await entrar(browser, comprador);
  });
  test.afterAll(async () => {
    await pp?.context().close();
    await pc?.context().close();
    await cerrarBase();
  });

  test("crear con precio mínimo: el proveedor ve el monto y quien puja solo que hay un mínimo", async () => {
    await abrirSubastas(pp);
    await pp.click("#btn-subasta-modal");
    await pp.fill("#subastaTitulo", lote);
    await pp.fill("#subastaPrecioBase", "500");
    await pp.locator("#subastaCategoria").selectOption({ index: 1 });
    // Un mínimo que no supera el base se avisa sin llegar al servidor
    await pp.fill("#subastaPrecioMinimo", "400");
    await pp.click("#btnGuardarSubasta");
    await expect(pp.locator("#modalSubasta")).toContainText("mayor que el precio base");
    await pp.fill("#subastaPrecioMinimo", "800");
    await pp.click("#btnGuardarSubasta");
    await expect(pp.locator(".aviso", { hasText: "Subasta creada" })).toBeVisible();
    [{ subasta_id: subastaId }] = await q<{ subasta_id: number }>(`SELECT subasta_id FROM subastas WHERE titulo_lote = $1`, [`Lote Subasta: ${lote}`]);

    await expect(pp.locator(`#subasta-minimo-${subastaId}`)).toContainText("Tiene precio mínimo (C$ 800)");
    await abrirSubastas(pc);
    await expect(pc.locator(`#subasta-minimo-${subastaId}`)).toHaveText(/^\s*Tiene precio mínimo\s*$/);
    await expect(pc.locator(`#subasta-editar-${subastaId}`)).toHaveCount(0);
  });

  test("editar la duración y el mínimo mientras no tenga pujas", async () => {
    await abrirSubastas(pp);
    await pp.click(`#subasta-editar-${subastaId}`);
    const modal = pp.locator("#modalEditarSubasta");
    await expect(modal.getByRole("heading")).toHaveText("Editar subasta");
    await expect(pp.locator("#editarDias")).toHaveValue("7");
    await expect(pp.locator("#editarMinimo")).toHaveValue("800");
    await pp.locator("#editarDias").selectOption("3");
    await pp.fill("#editarMinimo", "");
    await pp.click("#btnGuardarEdicionSubasta");
    await expect(pp.locator(".aviso", { hasText: "Guardamos los cambios" })).toBeVisible();
    await expect(modal).toBeHidden();
    await expect(pp.locator(`#subasta-minimo-${subastaId}`)).toHaveCount(0);
    await expect(pp.locator(`#subasta-cierre-${subastaId}`)).toContainText(/Cierra en (2 d|3 d)/);
  });

  test("con una puja ya no se edita ni se cancela", async () => {
    await abrirSubastas(pc);
    await pc.locator(`#subasta-input-${subastaId}`).fill("550");
    await pc.locator(`.auction-card:has(#subasta-input-${subastaId}) button.cta`).click();
    await expect(pc.locator(`#subasta-val-${subastaId}`)).toContainText("550");
    await abrirSubastas(pp);
    await expect(pp.locator(`#subasta-val-${subastaId}`)).toContainText("550");
    await expect(pp.locator(`#subasta-editar-${subastaId}`)).toHaveCount(0);
    await expect(pp.locator(`.auction-card:has(#subasta-val-${subastaId})`)).toContainText("Ya tiene pujas");
  });

  test("cancelar una subasta sin pujas", async () => {
    const otroLote = `Suela para cancelar ${sufijo()}`;
    const [{ categoria_id }] = await q<{ categoria_id: number }>(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    const [{ subasta_id: otra }] = await q<{ subasta_id: number }>(
      `INSERT INTO subastas (proveedor_id, categoria_id, titulo_lote, precio_base, precio_actual, fecha_fin, estado)
       VALUES ($1, $2, $3, 100, 100, now() + interval '5 days', 'Activa') RETURNING subasta_id`,
      [proveedor.id, categoria_id, `Lote Subasta: ${otroLote}`]
    );
    await abrirSubastas(pp);
    await pp.click(`#subasta-cancelar-${otra}`);
    await expect(ventana(pp).getByRole("heading")).toHaveText(`¿Cancelar la subasta «${otroLote}»?`);
    await ventana(pp).getByRole("button", { name: "Cancelar subasta" }).click();
    await expect(pp.locator(".aviso", { hasText: "Cancelaste la subasta" })).toBeVisible();
    await expect(pp.locator(`#subasta-cancelar-${otra}`)).toHaveCount(0);
    const [s] = await q<{ estado: string }>(`SELECT estado FROM subastas WHERE subasta_id = $1`, [otra]);
    expect(s.estado).toBe("Cancelada");
  });
});
