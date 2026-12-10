// ==========================================================================
// PÁGINA DE CADA PUBLICACIÓN (/publicacion/[id]): se abre sin sesión, lleva a entrar y vuelve,
// y desde ahí se solicita la compra en el Mercado con la ventana ya abierta.
// ==========================================================================
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { CLAVE, type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Página de cada publicación", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let ofertaId: number;
  const titulo = `Hebilla compartida ${sufijo()}`;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Herrajes Compartidos", 2);
    comprador = await crearCuenta("Emprendedor", "Taller Compartido", 1);
    pp = await entrar(browser, proveedor);
  });
  test.afterAll(async () => {
    await pp?.context().close();
    if (proveedor) await q("DELETE FROM ofertas WHERE proveedor_id = $1", [proveedor.id]);
    await cerrarBase();
  });

  test("el proveedor llega a su página desde la tarjeta", async () => {
    const r = await pp.request.post("/api/ofertas", {
      data: { titulo, precio: 80, unidad: "por docena", categoriaId: 1, subasta: false, descripcion: "Bronce envejecido.", cantidadDisponible: "12" },
    });
    expect(r.ok()).toBeTruthy();
    ofertaId = (await r.json()).ofertaId;
    await pp.goto("/mercado");
    await pp.locator(".listing-card", { hasText: titulo }).getByRole("link", { name: titulo }).click();
    await expect(pp).toHaveURL(new RegExp(`/publicacion/${ofertaId}$`));
    await expect(pp.getByRole("heading", { level: 1, name: titulo })).toBeVisible();
    await expect(pp.getByRole("link", { name: "Editar en el Mercado" })).toBeVisible();
  });

  test("sin sesión: ve la publicación, entra y vuelve; solicita la compra", async ({ browser }) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.goto(`/publicacion/${ofertaId}`);
    await expect(p.locator(".publicacion-quedan")).toContainText("Quedan 12");
    // axe (WCAG 2.1 AA) en claro y oscuro: sin infracciones graves
    // Sin transiciones: si axe mira a mitad del cambio de tema, ve colores intermedios
    await p.addStyleTag({ content: "*, *::before, *::after { transition: none !important; animation: none !important; }" });
    for (const tema of ["claro", "oscuro"]) {
      await p.evaluate((t) => (document.documentElement.dataset.tema = t), tema);
      await p.waitForTimeout(300);
      const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      const graves = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
      expect(graves.map((v) => `${tema}: ${v.id} ${v.nodes.map((n) => `${n.target.join(" ")} ${n.failureSummary ?? ""}`).join(", ")}`)).toEqual([]);
    }
    await p.getByRole("link", { name: "Inicia sesión para comprar" }).click();
    await p.fill("#login-email", comprador.email);
    await p.fill("#login-password", CLAVE);
    await p.click("#btn-submit-login");
    await expect(p).toHaveURL(new RegExp(`/publicacion/${ofertaId}$`), { timeout: 20_000 });
    await p.click("#btn-comprar-publicacion");
    await expect(p.locator("#compraQuedan")).toHaveText("Quedan 12", { timeout: 20_000 });
    await ctx.close();
  });

  test("?volver= con un truco para ir a otro sitio: después de entrar se queda en EntreLazados", async ({ browser }) => {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    // %09 es un tab: el navegador lo borra y "/\t/ejemplo.com" se volvería "//ejemplo.com"
    await p.goto("/login?volver=/%09/ejemplo.com");
    await p.fill("#login-email", comprador.email);
    await p.fill("#login-password", CLAVE);
    await p.click("#btn-submit-login");
    await expect(p).toHaveURL(/\/inicio(\?|$)/, { timeout: 20_000 });
    expect(new URL(p.url()).host).toBe(new URL(test.info().project.use.baseURL!).host);
    await ctx.close();
  });
});
