// ==========================================================================
// BOTÓN ATRÁS DESPUÉS DE CAMBIAR DE CUENTA
// En producción (Vercel) las páginas llegan con "public, max-age=0, must-revalidate" y el
// navegador puede guardarlas enteras en memoria (bfcache): al regresar mostraba la página
// tal como estaba, con la sesión de la cuenta anterior. ProveedorSitio escucha "pageshow"
// con persisted = true y, si la sesión cambió, recarga.
// Los navegadores que controla Playwright no restauran páginas de la bfcache, así que la
// prueba dispara el mismo evento que el navegador al restaurar la página.
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, CLAVE, cerrarBase, crearCuenta, entrar } from "./ayudas";

let alfa: Cuenta;
let beta: Cuenta;

// Lo que hace el navegador al mostrar una página guardada en la bfcache
const restaurarDeLaMemoria = (pagina: Page) =>
  pagina.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })));
const nombreEnElMenu = (pagina: Page) => pagina.locator(".user-nav-name").first();

// Cierra la sesión desde la página, como cerrarSesion(): POST /api/logout con la cookie
// y se borra lo guardado. (El cliente HTTP de Playwright no manda la cookie Secure por http.)
async function cerrarSesionDesde(pagina: Page) {
  const estado = await pagina.evaluate(async () => {
    const r = await fetch("/api/logout", { method: "POST" });
    localStorage.removeItem("userId");
    return r.status;
  });
  expect(estado).toBe(200);
  expect((await pagina.context().cookies()).find((c) => c.name === "sesion")?.value ?? "").toBe("");
}

// Espera a que ProveedorSitio registre su oyente de "pageshow". Su efecto siguiente pide
// /api/chat/no-leidos y React corre los efectos en orden: cuando sale esa petición, el
// oyente ya está. (En el CI la página hidrata después del login; un evento antes se pierde.)
async function listaParaRestaurar(pagina: Page) {
  await Promise.all([pagina.waitForRequest((r) => r.url().includes("/api/chat/no-leidos")), pagina.reload()]);
}

// Esa petición también la puede hacer la página vieja justo al recargar, y entonces el
// evento sale antes de que exista el oyente y se pierde. Por eso se repite el evento hasta
// ver el resultado (repetirlo no cambia nada: con la sesión cerrada, recargar es lo correcto).
async function restaurarHasta(pagina: Page, resultado: () => Promise<void>) {
  await expect(async () => {
    await restaurarDeLaMemoria(pagina).catch(() => {}); // si ya está recargando, no hay contexto
    await resultado();
  }).toPass({ timeout: 25_000, intervals: [1000, 2000, 3000] });
}

test.describe.serial("Botón Atrás tras cambiar de cuenta", () => {
  test.beforeAll(async () => {
    alfa = await crearCuenta("Emprendedor", "Cuenta Alfa Atras", 1);
    beta = await crearCuenta("Emprendedor", "Cuenta Beta Atras", 1);
  });
  test.afterAll(cerrarBase);

  test("si entró otra cuenta, la página restaurada se recarga con la sesión nueva", async ({ browser }) => {
    const pagina = await entrar(browser, alfa);
    await listaParaRestaurar(pagina);
    await expect(nombreEnElMenu(pagina)).toHaveText(alfa.nombre);

    // Otra pestaña del mismo navegador cierra la sesión y entra con la otra cuenta
    await cerrarSesionDesde(pagina);
    const otra = await pagina.context().newPage();
    await otra.goto("/login");
    await otra.evaluate(() => localStorage.clear()); // lo que hace cerrarSesion()
    await otra.fill("#login-email", beta.email);
    await otra.fill("#login-password", CLAVE);
    await Promise.all([otra.waitForURL(/\/inicio/), otra.click("#btn-submit-login")]);

    await pagina.bringToFront();
    await restaurarHasta(pagina, () => expect(nombreEnElMenu(pagina)).toHaveText(beta.nombre, { timeout: 4000 }));
    await pagina.context().close();
  });

  test("si se cerró la sesión, la página restaurada manda a /login", async ({ browser }) => {
    const pagina = await entrar(browser, alfa);
    await listaParaRestaurar(pagina);
    const consola: string[] = [];
    pagina.on("console", (m) => consola.push(`${m.type()}: ${m.text()}`.slice(0, 200)));
    pagina.on("framenavigated", (f) => f === pagina.mainFrame() && consola.push(`navegó a ${f.url()}`));
    await cerrarSesionDesde(pagina);
    const llego = await restaurarHasta(pagina, () => expect(pagina).toHaveURL(/\/login/, { timeout: 4000 })).then(
      () => true,
      () => false,
    );
    if (!llego) {
      // Diagnóstico para el CI: dónde quedó y con qué sesión
      const diagnostico = await pagina.evaluate(async () => ({
        url: location.pathname,
        menu: document.querySelector(".user-nav-name")?.textContent,
        userId: localStorage.getItem("userId"),
        sesion: (await fetch("/api/sesion")).status,
      })).catch((e) => ({ error: String(e) }));
      throw new Error(`No llegó a /login: ${JSON.stringify(diagnostico)}\n${consola.join("\n")}`);
    }
    await pagina.context().close();
  });

  test("con la misma sesión no recarga", async ({ browser }) => {
    const pagina = await entrar(browser, alfa);
    await listaParaRestaurar(pagina);
    await pagina.evaluate(() => ((window as unknown as { marca: number }).marca = 1));
    await restaurarDeLaMemoria(pagina);
    await pagina.waitForTimeout(1500); // da tiempo a la consulta a /api/sesion
    expect(await pagina.evaluate(() => (window as unknown as { marca?: number }).marca)).toBe(1);
    await expect(nombreEnElMenu(pagina)).toHaveText(alfa.nombre);
    await pagina.context().close();
  });

  // /login guardado en memoria: es la copia de antes de entrar (con la contraseña escrita)
  test("/login restaurado con una sesión abierta manda al inicio", async ({ browser }) => {
    const contexto = await browser.newContext();
    const login = await contexto.newPage();
    await login.goto("/login");
    await login.fill("#login-email", alfa.email);
    await login.fill("#login-password", CLAVE);
    // Mientras tanto, en otra pestaña se entra con la cuenta
    const otra = await contexto.newPage();
    await otra.goto("/login");
    await otra.fill("#login-email", alfa.email);
    await otra.fill("#login-password", CLAVE);
    await Promise.all([otra.waitForURL(/\/inicio/), otra.click("#btn-submit-login")]);
    await login.bringToFront();
    // Se repite el evento hasta que la página haya hidratado y lo atienda
    await expect(async () => {
      await restaurarDeLaMemoria(login).catch(() => {});
      await expect(login).toHaveURL(/\/inicio/, { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await contexto.close();
  });

  test("/login restaurado sin sesión borra la contraseña escrita", async ({ browser }) => {
    const contexto = await browser.newContext();
    const login = await contexto.newPage();
    await login.goto("/login");
    await login.fill("#login-email", alfa.email);
    await login.fill("#login-password", CLAVE);
    await expect(async () => {
      await restaurarDeLaMemoria(login);
      await expect(login.locator("#login-password")).toHaveValue("", { timeout: 1000 });
    }).toPass({ timeout: 15_000 });
    await expect(login).toHaveURL(/\/login/);
    await contexto.close();
  });
});
