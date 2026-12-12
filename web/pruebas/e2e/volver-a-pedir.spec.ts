// ==========================================================================
// VOLVER A PEDIR: desde una compra directa completada en el dashboard, la ventana de compra del
// Mercado abre con la misma publicación y cantidad (dashboard/_componentes/MisTratos.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Volver a pedir", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pc: Page;
  const titulo = `Ojetes repetidos ${sufijo()}`;
  let tratoId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Repetida", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Repetido", 1);
    pc = await entrar(browser, comprador);
    // Una compra directa de 7 unidades, ya completada
    const [{ categoria_id }] = await q<{ categoria_id: number }>(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    const [{ oferta_id }] = await q<{ oferta_id: number }>(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       VALUES ($1, $2, $3, 12, 'por ciento', 0) RETURNING oferta_id`,
      [proveedor.id, titulo, categoria_id]
    );
    [{ trato_id: tratoId }] = await q<{ trato_id: number }>(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total,
                                    cantidad, unidad_medida, precio_unitario, estado_trato)
       VALUES ($1, $2, 'Oferta', $3, $4, 84, 7, 'por ciento', 12, 'Completado') RETURNING trato_id`,
      [proveedor.id, comprador.id, oferta_id, `Compra directa: ${titulo}`]
    );
  });
  test.afterAll(async () => {
    await pc?.context().close();
    if (proveedor) {
      await q("DELETE FROM tratos_cerrados WHERE proveedor_id = $1", [proveedor.id]);
      await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    }
    await cerrarBase();
  });

  test("abre la ventana de compra con la misma cantidad", async () => {
    await pc.goto("/dashboard");
    const boton = pc.locator(`a[data-volver-a-pedir="${tratoId}"]`);
    await expect(boton).toHaveText(/Volver a pedir/);
    await boton.click();
    await expect(pc.locator("#modalCompra")).toBeVisible();
    await expect(pc.locator("#modalCompra")).toContainText(titulo);
    await expect(pc.locator("#compraCantidad")).toHaveValue("7");
    await expect(pc.locator("#compraTotal")).toHaveText(/C\$ 84[.,]00/);
    await pc.click("#btnEnviarCompra");
    await expect(pc.locator("#modalCompra")).toContainText("Solicitud enviada");

    // Con la solicitud nueva abierta, el dashboard dice por qué no se puede pedir otra vez
    await pc.goto("/dashboard");
    await expect(pc.locator(`[data-volver-a-pedir="${tratoId}"]`)).toHaveText("Ya tienes otra solicitud abierta de esto");
  });
});
