// ==========================================================================
// VERIFICACIÓN EN DOS PASOS: activarla con una app en Mi perfil, entrar con el código y con uno de
// respaldo, y desactivarla. Revisa con axe las pantallas nuevas (QR y segundo paso del login).
// ==========================================================================
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { CLAVE, type Cuenta, cerrarBase, crearCuenta, entrar, q } from "./ayudas";
import { codigoTotp, pasoActual } from "../../lib/dos-pasos-reglas";

async function sinInfraccionesGraves(pagina: Page, nombre: string) {
  const { violations } = await new AxeBuilder({ page: pagina }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const graves = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  expect(graves.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`), nombre).toEqual([]);
}

// Login por el formulario hasta el segundo paso
async function hastaElCodigo(browser: Browser, cuenta: Cuenta): Promise<Page> {
  const pagina = await (await browser.newContext()).newPage();
  await pagina.goto("/login");
  await pagina.fill("#login-email", cuenta.email);
  await pagina.fill("#login-password", CLAVE);
  await pagina.click("#btn-submit-login");
  await expect(pagina.locator("#login-codigo")).toBeFocused();
  return pagina;
}

test.describe.serial("Verificación en dos pasos", () => {
  test.afterAll(cerrarBase);
  let cuenta: Cuenta;
  let secreto = "";
  let respaldo: string[] = [];
  let pasoUsado = 0;

  test("se activa con una app desde Mi perfil y muestra los códigos de respaldo", async ({ browser }) => {
    cuenta = await crearCuenta("Emprendedor", "Taller Dos Pasos", 1);
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    await expect(p.locator("#dos-pasos-estado")).toContainText("te pediremos un código");
    await p.click("#btn-activar-dos-pasos");
    await expect(p.getByRole("radio", { name: /App de autenticación/ })).toBeChecked();
    await expect(p.getByRole("radio", { name: /Código por correo/ })).toBeDisabled(); // sin correo en las pruebas
    await p.getByRole("button", { name: "Continuar" }).click();

    await expect(p.locator(".dos-pasos-qr")).toBeVisible();
    secreto = (await p.locator(".dos-pasos-clave").textContent())?.trim() ?? "";
    expect(secreto).toMatch(/^[A-Z2-7]{32}$/);
    await sinInfraccionesGraves(p, "Mi perfil con el QR");

    await p.fill("#dos-pasos-codigo", "000000");
    await p.getByRole("button", { name: "Activar", exact: true }).click();
    await expect(p.locator("#dos-pasos-codigo-error")).toContainText("no coincide");

    pasoUsado = pasoActual();
    await p.fill("#dos-pasos-codigo", codigoTotp(secreto, pasoUsado));
    await p.getByRole("button", { name: "Activar", exact: true }).click();
    const lista = p.getByRole("list", { name: "Códigos de respaldo" });
    await expect(lista.getByRole("listitem")).toHaveCount(8);
    respaldo = (await lista.locator("code").allTextContents()).map((c) => c.trim());
    expect(respaldo.every((c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c))).toBe(true);
    await p.getByRole("button", { name: "Ya los guardé" }).click();
    await expect(p.locator("#dos-pasos-estado")).toContainText("Activa");
    await expect(p.locator("#dos-pasos-estado")).toContainText("8 códigos de respaldo");
    // Sigue con la sesión abierta (la cookie se renovó)
    await p.reload();
    await expect(p.locator("#dos-pasos-estado")).toContainText("Activa");
  });

  test("al entrar pide el código de la app", async ({ browser }) => {
    const p = await hastaElCodigo(browser, cuenta);
    await sinInfraccionesGraves(p, "Login, segundo paso");
    await p.fill("#login-codigo", "000000");
    await p.click("#btn-enviar-codigo");
    await expect(p.locator("#login-codigo-error")).toContainText("no es correcto");
    await expect(p).toHaveURL(/\/login/);
    // El paso siguiente al que se usó al activarla (el mismo no sirve dos veces)
    await p.fill("#login-codigo", codigoTotp(secreto, pasoUsado + 1));
    await Promise.all([p.waitForURL(/\/inicio(\?|$)/), p.click("#btn-enviar-codigo")]);
  });

  test("con un código de respaldo también entra, y Volver regresa a la contraseña", async ({ browser }) => {
    const p = await hastaElCodigo(browser, cuenta);
    await p.getByRole("button", { name: "Volver" }).click();
    await expect(p.locator("#login-password")).toBeFocused();
    await p.fill("#login-password", CLAVE);
    await p.click("#btn-submit-login");
    await p.fill("#login-codigo", respaldo[0].toLowerCase());
    await Promise.all([p.waitForURL(/\/inicio(\?|$)/), p.click("#btn-enviar-codigo")]);
    await expect(p.locator(".aviso").filter({ hasText: "código de respaldo" }).first()).toBeVisible();
  });

  test("se desactiva con la contraseña y un código, y vuelve a entrar con la contraseña sola", async ({ browser }) => {
    const p = await hastaElCodigo(browser, cuenta);
    await p.fill("#login-codigo", respaldo[1]);
    await Promise.all([p.waitForURL(/\/inicio(\?|$)/), p.click("#btn-enviar-codigo")]);
    await p.goto("/perfil");
    await expect(p.locator("#dos-pasos-estado")).toContainText("6 códigos de respaldo");
    await p.getByRole("button", { name: "Desactivar" }).click();
    await p.fill("#dos-pasos-contrasena", CLAVE);
    await p.fill("#dos-pasos-codigo", respaldo[2]);
    await p.locator("#dos-pasos").getByRole("button", { name: "Desactivar" }).click();
    await expect(p.locator("#dos-pasos-estado")).toContainText("te pediremos un código");

    const otra = await entrar(browser, cuenta);
    await expect(otra).toHaveURL(/\/inicio(\?|$)/);
  });

  test("un administrador sin verificación en dos pasos debe activarla antes de usar el panel", async ({ browser }) => {
    const admin = await crearCuenta("Emprendedor", "Admin Nuevo", 1);
    await q(`UPDATE usuarios SET tipo_rol = 'Administrador' WHERE usuario_id = $1`, [admin.id]);
    const p = await entrar(browser, admin);
    await p.goto("/admin");
    await expect(p.getByRole("heading", { level: 1 })).toHaveText("Activa la verificación en dos pasos");
    await sinInfraccionesGraves(p, "Pantalla obligatoria del administrador");
    await p.click("#btn-activar-dos-pasos");
    await p.getByRole("button", { name: "Continuar" }).click();
    const clave = (await p.locator(".dos-pasos-clave").textContent())?.trim() ?? "";
    await p.fill("#dos-pasos-codigo", codigoTotp(clave, pasoActual()));
    await p.getByRole("button", { name: "Activar", exact: true }).click();
    await expect(p.getByRole("list", { name: "Códigos de respaldo" }).getByRole("listitem")).toHaveCount(8);
    await Promise.all([p.waitForEvent("load"), p.getByRole("button", { name: "Ya los guardé" }).click()]);
    await expect(p).toHaveURL(/\/admin(\?|$)/);
    await expect(p.locator("#denuncias")).toBeVisible(); // el panel, ya sin la pantalla obligatoria
    await expect(p.getByText("Activa la verificación en dos pasos")).toHaveCount(0);
    // En Mi perfil no aparece «Desactivar»
    await p.goto("/perfil");
    await expect(p.locator("#dos-pasos-estado")).toContainText("obligatoria");
    await expect(p.locator("#dos-pasos").getByRole("button", { name: "Desactivar" })).toHaveCount(0);
  });
});
