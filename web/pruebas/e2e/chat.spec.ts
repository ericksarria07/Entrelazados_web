// ==========================================================================
// CHAT: buscar a alguien nuevo, conversación por páginas, límite de envíos y
// pestaña oculta (chat/_componentes/Chat.tsx)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

// Playwright siempre deja la pestaña visible: se simula lo que ve la página al ocultarse
const ocultar = (p: Page, oculta: boolean) =>
  p.evaluate((v) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => v });
    document.dispatchEvent(new Event("visibilitychange"));
  }, oculta);

test.describe.serial("Chat", () => {
  let yo: Cuenta;
  let otra: Cuenta;
  let p: Page;
  const nombre = `Tenería Ñandú ${sufijo()}`;

  test.beforeAll(async ({ browser }) => {
    yo = await crearCuenta("Emprendedor", "Taller Chat", 1);
    otra = await crearCuenta("Proveedor", "Teneria Chat", 2);
    await q(`UPDATE perfiles_usuarios SET nombre_razon_social = $1 WHERE usuario_id = $2`, [nombre, otra.id]);
    p = await entrar(browser, yo);
  });
  test.afterAll(async () => {
    await p?.context().close();
    await cerrarBase();
  });

  test("sin conversaciones: busca por nombre sin acentos y escribe por primera vez", async () => {
    await p.goto("/chat");
    const lista = p.locator("#lista-contactos");
    await expect(lista).toContainText("Todavía no tienes conversaciones");
    await p.fill("#buscar-contacto", "zzz-nadie");
    await expect(lista).toContainText("No encontramos a nadie");
    await p.fill("#buscar-contacto", nombre.replace("Tenería Ñandú", "teneria nandu"));
    await lista.locator(`#contacto-${otra.id}`).click();
    await expect(p.locator("#chat-vendor-name")).toHaveText(nombre);
    await p.fill("#chat-text", "Hola, es mi primer mensaje");
    await p.press("#chat-text", "Enter");
    await expect(p.locator("#chat-msgs")).toContainText("mi primer mensaje", { timeout: 15_000 });
    await expect(p.locator("#chat-text")).toHaveValue("");
    // Ya es una conversación: sale en la lista sin buscar
    await p.getByRole("button", { name: "Volver a los contactos" }).click();
    await expect(p.locator("#buscar-contacto")).toHaveValue("");
    await expect(lista.locator(`#contacto-${otra.id}`)).toBeVisible({ timeout: 15_000 });
  });

  test("conversación larga: los últimos 50 y «Ver anteriores» sin que salte", async () => {
    await q(
      `INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto)
       SELECT $1, $2, 'lote número ' || n || '.' FROM generate_series(1, 69) n ORDER BY n`,
      [otra.id, yo.id]
    );
    await p.goto(`/chat?contacto=${otra.id}`);
    const mensajes = p.locator("#chat-msgs .msg");
    await expect(mensajes).toHaveCount(50, { timeout: 15_000 });
    await expect(mensajes.last()).toBeInViewport();
    const boton = p.locator("#btn-anteriores");
    await boton.scrollIntoViewIfNeeded();
    const primero = mensajes.filter({ hasText: "lote número 20." });
    await boton.focus();
    const altura = (await primero.boundingBox())!.y;
    await p.keyboard.press("Enter");
    await expect(mensajes).toHaveCount(70, { timeout: 15_000 });
    expect(Math.abs((await primero.boundingBox())!.y - altura)).toBeLessThan(3);
    await expect(boton).toHaveCount(0);
    await expect(p.locator("#chat-msgs")).toBeFocused();
    // La siguiente consulta automática no los quita
    await p.waitForResponse((r) => r.url().includes("/api/chat/mensajes"));
    await expect(mensajes).toHaveCount(70);
  });

  test("pestaña oculta: no consulta ni marca vistos; al volver se actualiza", async () => {
    await ocultar(p, true);
    await p.waitForTimeout(1500); // lo que ya estaba en camino
    let consultas = 0;
    const contar = (r: { url(): string }) => void (r.url().includes("/api/chat/mensajes") && consultas++);
    p.on("request", contar);
    const [{ id }] = await q<{ id: number }>(
      `INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, 'con la pestaña oculta') RETURNING mensaje_id AS id`,
      [otra.id, yo.id]
    );
    const leido = async () => (await q<{ es_leido: boolean }>(`SELECT es_leido FROM mensajes_chat WHERE mensaje_id = $1`, [id]))[0].es_leido;
    await p.waitForTimeout(5000);
    p.off("request", contar);
    expect(consultas).toBe(0);
    expect(await leido()).toBe(false);
    await ocultar(p, false);
    await expect(p.locator("#chat-msgs")).toContainText("con la pestaña oculta", { timeout: 15_000 });
    expect(await leido()).toBe(true);
  });

  test("al pasarse del límite avisa y no se pierde el texto", async () => {
    await q(
      `INSERT INTO limites_uso (clave, cuenta, vence) VALUES ($1, 20, now() + interval '1 minute')
       ON CONFLICT (clave) DO UPDATE SET cuenta = 20, vence = EXCLUDED.vence`,
      [`chat:u${yo.id}`]
    );
    await p.fill("#chat-text", "uno más");
    await p.press("#chat-text", "Enter");
    await expect(p.locator("#avisos [role=alert]")).toContainText("muy rápido", { timeout: 15_000 });
    await expect(p.locator("#chat-text")).toHaveValue("uno más");
  });

  test("manda una foto y la otra persona la ve; nadie más puede abrirla", async ({ browser }) => {
    // La prueba anterior se pasó del límite de 20 mensajes por minuto a propósito
    await q("DELETE FROM limites_uso WHERE clave = $1", [`chat:u${yo.id}`]);
    await p.goto(`/chat?contacto=${otra.id}`);
    await expect(p.locator("#chat-vendor-name")).toHaveText(nombre);
    await p.fill("#chat-text", "Este es el color");
    await p.setInputFiles("#chat-foto", { name: "color.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAK0lEQVR4nO3NMQ0AAAgDsClBCTrRiww4mvRvputExGKxWCwWi8VisVj8N14nQmU9bMSkgwAAAABJRU5ErkJggg==", "base64") });
    const mia = p.locator("#chat-msgs .msg.me").last().getByRole("img", { name: "Foto que enviaste" });
    await expect(mia).toBeVisible({ timeout: 15_000 });
    await expect(p.locator("#chat-msgs .msg.me").last()).toContainText("Este es el color");
    await expect(p.locator("#chat-text")).toHaveValue("");
    const otraPagina = await entrar(browser, otra);
    await otraPagina.goto(`/chat?contacto=${yo.id}`);
    const suya = otraPagina.getByRole("img", { name: "Foto que te enviaron" }).last();
    await expect(suya).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => suya.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    // La dirección no sirve sin sesión
    const url = await suya.getAttribute("src");
    const sinSesion = await browser.newContext();
    expect((await sinSesion.request.get(url!)).status()).toBe(401);
    await sinSesion.close();
    await otraPagina.context().close();
  });
});
