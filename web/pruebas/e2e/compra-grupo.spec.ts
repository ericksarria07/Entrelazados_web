// ==========================================================================
// COMPRA EN GRUPO: un taller la abre desde la tarjeta («Comprar en grupo»), otro taller cercano se
// suma en la pestaña «En grupo» y, al llegar a la meta, a cada uno le queda su solicitud de compra
// al precio por cantidad.
// ==========================================================================
import { expect, test } from "@playwright/test";
import { cerrarBase, crearCuenta, entrar, q } from "./ayudas";

const TITULO = "Cuero para comprar en grupo E2E";

test.describe.serial("Compra en grupo", () => {
  test.afterAll(async () => {
    await q(`DELETE FROM ofertas WHERE titulo_material = $1`, [TITULO]);
    await cerrarBase();
  });

  test("abrir desde la tarjeta, sumarse y lograr la meta", async ({ browser }) => {
    const proveedor = await crearCuenta("Proveedor", "Curtiembre Grupo E2E", 1);
    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km, escalones_precio)
       SELECT $1, $2, min(categoria_id), 50, 'por pie²', 0, '[{"desde": 100, "precio": 40}]'::jsonb FROM categorias_materiales`,
      [proveedor.id, TITULO]
    );
    const [ofertaId] = (await q<{ oferta_id: number }>(`SELECT oferta_id FROM ofertas WHERE titulo_material = $1`, [TITULO])).map((f) => f.oferta_id);
    const uno = await crearCuenta("Emprendedor", "Taller Grupo Uno E2E", 1);
    const dos = await crearCuenta("Emprendedor", "Taller Grupo Dos E2E", 1);

    // El primero la abre desde la tarjeta de la publicación
    const p1 = await entrar(browser, uno);
    await p1.goto(`/mercado?oferta=${ofertaId}`);
    await p1.locator(`[data-grupo-oferta='${ofertaId}']`).click();
    const ventana = p1.locator("#modalGrupo");
    await expect(ventana.getByRole("heading", { name: "Comprar en grupo" })).toBeVisible();
    await ventana.locator("#grupoCantidad").fill("60");
    await ventana.getByRole("button", { name: "Abrir la compra en grupo" }).click();
    const tarjeta1 = p1.locator("#tab-grupos li", { hasText: TITULO });
    await expect(tarjeta1).toContainText("60 de 100");
    await expect(tarjeta1).toContainText("vos: 60");

    // El segundo se suma desde la pestaña «En grupo» y completa la meta
    const p2 = await entrar(browser, dos);
    await p2.goto("/mercado#tab-grupos");
    const tarjeta2 = p2.locator("#tab-grupos li", { hasText: TITULO });
    await expect(tarjeta2).toContainText("60 de 100");
    await tarjeta2.locator("input").fill("40");
    await tarjeta2.getByRole("button", { name: "Sumarme" }).click();
    // Lograda: el grupo sale de la lista de abiertos y cada uno tiene su solicitud al precio de la meta
    await expect(p2.locator("#tab-grupos li", { hasText: TITULO })).toHaveCount(0);
    const tratos = await q<{ emprendedor_id: number; precio_unitario: string }>(
      `SELECT emprendedor_id, precio_unitario FROM tratos_cerrados WHERE origen_id = $1 AND compra_grupo_id IS NOT NULL ORDER BY emprendedor_id`,
      [ofertaId]
    );
    expect(tratos.map((t) => t.emprendedor_id).sort()).toEqual([uno.id, dos.id].sort());
    expect(tratos.every((t) => Number(t.precio_unitario) === 40)).toBe(true);
  });
});
