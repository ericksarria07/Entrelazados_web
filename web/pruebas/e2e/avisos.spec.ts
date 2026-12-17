// ==========================================================================
// AVISOS PROPIOS: errores junto al campo, ventanas con teclado y mensajes que
// sobreviven al cambio de página (componentes/Avisos.tsx, lib/cliente/errores.tsx)
// ==========================================================================
import { expect, test } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, CLAVE, entrar, q, sufijo, ventana } from "./ayudas";

test.describe.serial("Avisos propios", () => {
  let proveedor: Cuenta;
  test.beforeAll(async () => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Avisos", 1);
  });
  test.afterAll(cerrarBase);

  test("entrar: el error sale junto a su campo y se va al corregirlo", async ({ page }) => {
    await page.goto("/login");
    await page.fill("#login-email", "correo@sin-dominio");
    await page.click("#btn-submit-login");
    const correo = page.locator("#login-email");
    await expect(correo).toBeFocused();
    await expect(correo).toHaveAttribute("aria-invalid", "true");
    await expect(correo).toHaveAccessibleDescription(/correo válido/);
    await expect(page.locator("#login-password-error")).toContainText("Escribí tu contraseña");
    await correo.fill(proveedor.email);
    await expect(page.locator("#login-email-error")).toHaveCount(0);
    await page.fill("#login-password", "no-es-esta");
    await page.click("#btn-submit-login");
    await expect(page.locator("#general-error")).toContainText("incorrect");
    // Al entrar, el saludo aparece en la página siguiente
    await page.fill("#login-password", CLAVE);
    await Promise.all([page.waitForURL(/\/inicio/), page.click("#btn-submit-login")]);
    await expect(page.locator("#avisos [role=status]")).toContainText(proveedor.nombre);
  });

  test("crear cuenta: errores por campo y ventana al terminar", async ({ page }) => {
    await page.goto("/unirse");
    // Primero se elige el perfil (pantalla 1); después aparecen los campos
    await page.click("#optProveedor");
    await page.click("#registerForm button[type=submit]");
    await expect(page.locator("#registerForm .error-campo")).toHaveCount(7);
    await expect(page.locator("#nombreNegocio")).toBeFocused();
    await page.fill("#nombreNegocio", "Taller Avisos");
    await page.fill("#correo", `taller.avisos.${sufijo()}@e2e.example.com`);
    await page.fill("#telefono", "88880000");
    await page.selectOption("#deptoId", "Managua");
    await page.fill("#password", CLAVE);
    await page.fill("#confirmPassword", "otra-distinta");
    await page.click("#registerForm button[type=submit]");
    await expect(page.locator("#confirmPassword-error")).toContainText("no coinciden");
    await page.fill("#confirmPassword", CLAVE);
    await page.click("#registerForm button[type=submit]");
    await expect(page.locator("#acepta")).toBeFocused();
    await expect(page.locator("#acepta-error")).toContainText("acepta los términos");
    await page.check("#acepta");
    await page.click("#registerForm button[type=submit]");
    await ventana(page).getByRole("button", { name: "Ir a iniciar sesión" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("eliminar una oferta: Escape cancela y devuelve el foco; Eliminar la borra", async ({ browser }) => {
    const titulo = `Oferta avisos ${sufijo()}`;
    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       SELECT $1, $2, min(categoria_id), 100, 'por pie²', 0 FROM categorias_materiales`,
      [proveedor.id, titulo]
    );
    const hay = async () => (await q(`SELECT 1 FROM ofertas WHERE titulo_material = $1`, [titulo])).length;
    const p = await entrar(browser, proveedor);
    await p.goto("/mercado");
    const boton = p.locator("[data-oferta]", { hasText: titulo }).getByRole("button", { name: "Eliminar" });
    await boton.focus();
    await p.keyboard.press("Enter");
    await expect(ventana(p)).toBeVisible();
    await expect(ventana(p).getByRole("button", { name: "Cancelar" })).toBeFocused();
    await p.keyboard.press("Escape");
    await expect(ventana(p)).toHaveCount(0);
    await expect(boton).toBeFocused();
    expect(await hay()).toBe(1);
    await p.keyboard.press("Enter");
    await ventana(p).getByRole("button", { name: "Eliminar oferta" }).click();
    await expect(p.locator("#avisos [role=status]")).toContainText("eliminada");
    expect(await hay()).toBe(0);
    await p.context().close();
  });

  test("favoritos: el corazón guardado se ve relleno", async ({ browser }) => {
    const titulo = `Oferta corazón ${sufijo()}`;
    await q(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       SELECT $1, $2, min(categoria_id), 100, 'por pie²', 0 FROM categorias_materiales`,
      [proveedor.id, titulo]
    );
    const p = await entrar(browser, await crearCuenta("Emprendedor", "Taller Corazón", 2));
    try {
      await p.goto("/mercado");
      const corazon = p.locator("[data-oferta]", { hasText: titulo }).locator(".btn-fav");
      await expect(corazon.locator(".ti-heart")).toBeVisible();
      await Promise.all([
        p.waitForResponse((r) => r.url().includes("/api/favoritos/") && r.request().method() === "POST"),
        corazon.click(),
      ]);
      await expect(corazon).toHaveAttribute("aria-pressed", "true");
      await expect(corazon).toContainText("♥");
    } finally {
      await p.context().close();
      await q(`DELETE FROM ofertas WHERE titulo_material = $1`, [titulo]);
    }
  });

  test("sesión vencida: lo explica en /login", async ({ browser }) => {
    const p = await entrar(browser, proveedor);
    await p.goto("/mercado");
    await expect(p.locator("#contenedor-ofertas")).toBeVisible();
    await p.context().clearCookies();
    // El clic no espera la navegación: la manda el sitio solo al recibir el 401 (lib/cliente/api.ts)
    // y en el CI el click() de Playwright a veces se quedaba esperándola aunque ya estaba en /login
    await p.locator(".tab", { hasText: "Favoritos" }).evaluate((b: HTMLElement) => b.click());
    await expect(p).toHaveURL(/\/login/);
    await expect(p.locator("#avisos [role=alert]")).toContainText("Tu sesión expiró");
    await p.context().close();
  });
});
