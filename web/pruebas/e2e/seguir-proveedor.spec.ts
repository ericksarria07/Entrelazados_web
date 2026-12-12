// ==========================================================================
// SEGUIR A UN PROVEEDOR: seguirlo desde su perfil, verlo en Favoritos y Alertas y recibir el
// aviso en la campana cuando publica (componentes/sitio/BotonSeguir.tsx, lib/seguimientos.ts)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Seguir a un proveedor", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let pc: Page;
  const titulo = `Cuero de quien sigo ${sufijo()}`;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Seguida", 1);
    comprador = await crearCuenta("Emprendedor", "Taller Seguidor", 1);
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

  test("seguir desde el perfil y verlo en Favoritos y Alertas", async () => {
    await pc.goto(`/perfil-publico?id=${proveedor.id}`);
    const boton = pc.locator("#btn-seguir");
    await expect(boton).toHaveText(/Seguir/);
    await expect(boton).toHaveAttribute("aria-pressed", "false");
    await boton.click();
    await expect(boton).toHaveAttribute("aria-pressed", "true");
    await expect(boton).toHaveText(/Siguiendo/);
    await pc.reload();
    await expect(pc.locator(".cifra", { hasText: "Seguidor" }).locator("strong")).toHaveText("1");

    await pc.goto("/mercado#tab-favorites");
    await pc.reload();
    await expect(pc.locator(`#lista-seguidos [data-seguido="${proveedor.id}"]`)).toContainText("Curtiembre Seguida");
  });

  test("cuando publica, el aviso llega a la campana", async () => {
    const [{ categoria_id }] = await q<{ categoria_id: number }>(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    await pp.goto("/mercado");
    const estado = await pp.evaluate(
      async ({ titulo, categoria_id }) =>
        (
          await fetch("/api/ofertas", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ titulo, unidad: "por pie²", precio: 30, categoriaId: categoria_id, subasta: false }),
          })
        ).status,
      { titulo, categoria_id }
    );
    expect(estado).toBe(200);
    await pc.goto("/inicio");
    await expect(async () => {
      await pc.reload();
      await expect(pc.locator("button.campana-ent")).toHaveAttribute("aria-label", /sin leer/, { timeout: 2000 });
    }).toPass({ timeout: 15_000 });
    await pc.locator("button.campana-ent").click();
    await expect(pc.locator(".panel-notif")).toContainText(`Curtiembre Seguida publicó: ${titulo}`);
  });

  test("dejar de seguir desde la lista", async () => {
    await pc.goto("/mercado#tab-favorites");
    await pc.reload();
    await pc.getByRole("button", { name: "Dejar de seguir a Curtiembre Seguida" }).click();
    await expect(pc.locator("#lista-seguidos")).toContainText("Todavía no sigues a ningún proveedor.");
  });
});
