// ==========================================================================
// PRIMEROS PASOS EN /inicio: una cuenta nueva ve «0 de 4»; cada paso se marca solo con su dato
// (aquí, publicar) y «Ocultar» la esconde en ese navegador. El emprendedor tiene sus propios pasos.
// ==========================================================================
import { expect, test } from "@playwright/test";
import { cerrarBase, crearCuenta, entrar, q } from "./ayudas";

test.describe.serial("Primeros pasos", () => {
  // La publicación de prueba se borra al final: otras pruebas buscan ofertas cerca de sus compradores
  test.afterAll(async () => {
    await q(`DELETE FROM ofertas WHERE titulo_material = 'Badana para primeros pasos'`);
    await cerrarBase();
  });

  test("proveedor: avanza al publicar y se puede ocultar", async ({ browser }) => {
    const yo = await crearCuenta("Proveedor", "Curtiembre Primeros Pasos", 1);
    const p = await entrar(browser, yo);
    await p.goto("/inicio");
    const tarjeta = p.locator("section[aria-labelledby='titulo-primeros-pasos']");
    await expect(tarjeta.getByRole("heading", { level: 2 })).toContainText("Dejá tu cuenta lista · 0 de 4");
    await expect(tarjeta.locator("[data-paso]")).toHaveCount(4);
    await expect(tarjeta.locator("[data-paso='ubicacion'] a")).toHaveAttribute("href", "/perfil?editar=ubicacion#ubicacion");

    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       SELECT $1, 'Badana para primeros pasos', min(categoria_id), 100, 'por pie²', 0 FROM categorias_materiales`,
      [yo.id]
    );
    await p.reload();
    await expect(tarjeta.getByRole("heading", { level: 2 })).toContainText("1 de 4");
    await expect(tarjeta.locator("[data-paso='publicar']")).toContainText("Listo.");
    await expect(tarjeta.locator("[data-paso='publicar'] a")).toHaveCount(0);

    // El enlace del mapa abre «Editar perfil» con el mapa a la vista
    await tarjeta.locator("[data-paso='ubicacion'] a").click();
    await expect(p).toHaveURL(/\/perfil\?editar=ubicacion#ubicacion$/);
    await expect(p.locator("#ubicacion")).toBeAttached();

    await p.goto("/inicio");
    await tarjeta.getByRole("button", { name: "Ocultar" }).click();
    await expect(tarjeta).toHaveCount(0);
    await p.reload();
    await expect(p.locator("section[aria-labelledby='titulo-primeros-pasos']")).toHaveCount(0);
  });

  test("emprendedor: sus pasos son cotización y alerta", async ({ browser }) => {
    const yo = await crearCuenta("Emprendedor", "Taller Primeros Pasos", 1);
    const p = await entrar(browser, yo);
    await p.goto("/inicio");
    const tarjeta = p.locator("section[aria-labelledby='titulo-primeros-pasos']");
    await expect(tarjeta.locator("[data-paso]")).toHaveCount(4);
    await expect(tarjeta.locator("[data-paso='pedido'] a")).toHaveAttribute("href", "/mercado#tab-pedidos");
    await expect(tarjeta.locator("[data-paso='alerta'] a")).toHaveAttribute("href", "/mercado#tab-favorites");
  });
});
