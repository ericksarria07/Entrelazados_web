// ==========================================================================
// ACCESIBILIDAD AUTOMÁTICA CON AXE (WCAG 2.1 A y AA)
// Revisa las páginas públicas (también la 404) y las de sesión en tamaño de celular, en modo claro y oscuro.
// Falla con las infracciones "critical" y "serious" (contraste, etiquetas, nombres de
// botones...). Las "moderate" y "minor" se listan en la consola sin fallar.
// ==========================================================================
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, ventana } from "./ayudas";
import { VERSION_LEGAL } from "../../lib/legal";

const ETIQUETAS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

async function revisar(pagina: Page, nombre: string) {
  // Espera a que la página pinte su contenido. No sirve "networkidle": el chat consulta
  // mensajes cada 2 s y la red nunca queda quieta.
  await pagina.waitForLoadState("load");
  await pagina.locator("#contenido-principal").first().waitFor({ timeout: 15_000 }).catch(() => {});
  await pagina.waitForTimeout(700);
  const { violations } = await new AxeBuilder({ page: pagina }).withTags(ETIQUETAS).analyze();
  const graves = violations.filter((v) => v.impact === "critical" || v.impact === "serious");
  const menores = violations.filter((v) => !graves.includes(v));
  for (const v of menores) console.log(`  [${nombre}] ${v.impact}: ${v.id} (${v.nodes.length}) ${v.help}`);
  const detalle = graves
    .map((v) => `${v.impact} ${v.id}: ${v.help}\n${v.nodes.slice(0, 4).map((n) => `    ${n.target.join(" ")}  ${n.failureSummary?.split("\n")[1] ?? ""}`).join("\n")}`)
    .join("\n");
  // soft: sigue con las demás páginas y al final muestra todo lo que encontró
  expect.soft(graves.length, `${nombre}:\n${detalle}`).toBe(0);
}

let cuenta: Cuenta;
let contacto: Cuenta;

test.describe.serial("Accesibilidad (axe)", () => {
  // Cada prueba revisa cinco páginas con axe
  test.describe.configure({ timeout: 120_000 });

  test.beforeAll(async () => {
    cuenta = await crearCuenta("Proveedor", "Curtiembre Accesible", 1);
    await q(`INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
             SELECT $1, 'Badana accesible', min(categoria_id), 100, 'por pie²', 0 FROM categorias_materiales`, [cuenta.id]);
    contacto = await crearCuenta("Emprendedor", "Taller Accesible", 2);
    await q(`INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto)
             SELECT CASE WHEN n % 2 = 0 THEN $1::int ELSE $2::int END, CASE WHEN n % 2 = 0 THEN $2::int ELSE $1::int END, 'Mensaje ' || n
             FROM generate_series(1, 60) n ORDER BY n`, [cuenta.id, contacto.id]);
    await q(`INSERT INTO denuncias (denunciante_id, denunciado_id, tipo, motivo, detalle, copia)
             VALUES ($1, $2, 'Conversacion', 'Acoso', 'Me insultó', '{"mensajes":[{"suyo":true,"texto":"Mensaje de prueba","fecha":"2026-12-01T10:00:00Z"}]}')`, [contacto.id, cuenta.id]);
  });

  test.afterAll(async () => {
    // Otras pruebas cuentan con que no haya ofertas cerca de Managua
    await q(`DELETE FROM ofertas WHERE proveedor_id = $1`, [cuenta.id]);
    await cerrarBase();
  });

  for (const tema of ["claro", "oscuro"] as const) {
    test(`páginas públicas (modo ${tema})`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("entrelazados-tema", t), tema);
      for (const ruta of ["/", "/login", "/unirse", "/ayuda", "/calculadora", "/terminos", "/privacidad", "/restablecer", `/perfil-publico?id=${cuenta.id}`, "/pagina-que-no-existe"]) {
        await page.goto(ruta);
        await revisar(page, `${ruta} (${tema})`);
      }
    });

    test(`páginas con sesión (modo ${tema})`, async ({ browser }) => {
      const page = await entrar(browser, cuenta);
      await page.evaluate((t) => localStorage.setItem("entrelazados-tema", t), tema);
      for (const ruta of ["/inicio", "/mercado", "/perfil", "/dashboard", "/chat"]) {
        await page.goto(ruta);
        await revisar(page, `${ruta} (${tema})`);
      }
      await page.goto("/perfil");
      await page.click("#btn-cambiar-clave");
      await page.click("#form-cambiar-clave button[type=submit]");
      await expect(page.locator("#clave-actual-error")).toBeVisible();
      await revisar(page, `cambiar la contraseña (${tema})`);
      await page.goto(`/chat?contacto=${contacto.id}`);
      await expect(page.locator("#btn-anteriores")).toBeAttached({ timeout: 15_000 });
      await revisar(page, `conversación del chat (${tema})`);
      // Denunciar la conversación y bloquear
      await page.click('[data-denunciar="Conversacion"]');
      await page.click("dialog.ventana-denuncia button[type=submit]");
      await expect(page.locator("#denunciaMotivo-error")).toBeVisible();
      await revisar(page, `ventana de denunciar (${tema})`);
      await page.keyboard.press("Escape");
      await page.click("#btn-bloquear");
      await ventana(page).getByRole("button", { name: "Bloquear" }).click();
      await expect(page.locator("#btn-desbloquear")).toBeVisible();
      await revisar(page, `chat con alguien bloqueado (${tema})`);
      await page.click("#btn-desbloquear");
      await expect(page.locator("#chat-text")).toBeVisible();
      await q(`UPDATE usuarios SET terminos_version = NULL WHERE usuario_id = $1`, [cuenta.id]);
      await page.goto("/inicio");
      await page.click("#form-aceptar-terminos button[type=submit]");
      await expect(page.locator("#acepta-error")).toBeVisible();
      await revisar(page, `aceptar los términos (${tema})`);
      await q(`UPDATE usuarios SET terminos_version = $2 WHERE usuario_id = $1`, [cuenta.id, VERSION_LEGAL]);
      await page.context().close();
    });

    test(`panel de denuncias (modo ${tema})`, async ({ browser }) => {
      const page = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
      await page.evaluate((t) => localStorage.setItem("entrelazados-tema", t), tema);
      await page.goto("/admin");
      const denuncia = page.locator("#denuncias .denuncia", { hasText: "Me insultó" });
      await denuncia.getByText("Ver lo denunciado").click();
      await expect(denuncia.locator(".denuncia-mensajes")).toBeVisible();
      await revisar(page, `panel de denuncias (${tema})`);
      await page.context().close();
    });

    test(`ventanas, avisos y errores de campo (modo ${tema})`, async ({ browser }) => {
      const page = await entrar(browser, cuenta);
      await page.evaluate((t) => localStorage.setItem("entrelazados-tema", t), tema);
      await page.goto("/perfil");
      await page.click("#btn-eliminar-cuenta");
      await page.click("#form-eliminar-cuenta button[type=submit]");
      await expect(page.locator("#eliminar-contrasena-error")).toBeVisible();
      await revisar(page, `eliminar la cuenta (${tema})`);
      await page.goto("/mercado");
      await page.click("#btn-publicar-modal");
      await page.click("#btnGuardarOferta");
      await expect(page.locator("#ofertaTitulo-error")).toBeVisible();
      await revisar(page, `publicar con errores (${tema})`);
      await page.keyboard.press("Escape");
      await page.locator("[data-oferta] button", { hasText: "Eliminar" }).first().click();
      await revisar(page, `confirmar (${tema})`);
      await page.keyboard.press("Escape");
      await expect(ventana(page)).toHaveCount(0);
      await page.context().close();
    });
  }
});
