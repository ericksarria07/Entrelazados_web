// ==========================================================================
// LOS FLUJOS CLAVE DE ENTRELAZADOS, DE PUNTA A PUNTA (ROADMAP 2.8)
//   1. El proveedor publica una oferta (se abre su subasta de 7 días).
//      1d. Otra oferta, sin subasta, se compra directo: solicitar, aceptar y completar.
//   2. Dos emprendedores pujan; el segundo supera al primero.
//   3. La subasta cierra: el ganador ve el trato, el proveedor lo completa,
//      el ganador califica y abre el comprobante.
//   4. Comprador y proveedor se escriben por el chat.
//   5. Un emprendedor edita su perfil.
// Cada persona usa su propio navegador (contexto) con su cookie de sesión.
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo, ventana } from "./ayudas";

let proveedor: Cuenta, comprador1: Cuenta, comprador2: Cuenta;
let pProveedor: Page, pComprador1: Page, pComprador2: Page;
let subastaId = 0;
let TITULO = "";

test.describe.serial("Flujos clave", () => {
  test.beforeAll(async ({ browser }) => {
    TITULO = `Cuero vacuno E2E ${sufijo()}`;
    proveedor = await crearCuenta("Proveedor", "Curtiembre E2E", 2);
    comprador1 = await crearCuenta("Emprendedor", "Zapateria Uno E2E", 1);
    comprador2 = await crearCuenta("Emprendedor", "Zapateria Dos E2E", 3);
    pProveedor = await entrar(browser, proveedor);
    pComprador1 = await entrar(browser, comprador1);
    pComprador2 = await entrar(browser, comprador2);
  });

  test.afterAll(async () => {
    await cerrarBase();
  });

  test("1. El proveedor publica una oferta y se abre su subasta", async () => {
    const p = pProveedor;
    await p.goto("/mercado");
    await p.click("#btn-publicar-modal");
    await expect(p.locator("#modalOferta")).toBeVisible();
    await p.fill("#ofertaTitulo", TITULO);
    await p.fill("#ofertaDescripcion", "Curtido al vegetal, 1.8 mm, color café.");
    await p.fill("#ofertaPrecio", "500");
    await p.fill("#ofertaUnidad", "por pie²");
    await p.selectOption("#ofertaCategoria", { index: 1 });
    await p.click("#btnGuardarOferta");
    await expect(p.locator("#modalOferta")).toBeHidden({ timeout: 20_000 });
    await expect(p.locator("#contenedor-ofertas")).toContainText(TITULO);

    const [s] = await q<{ subasta_id: number }>(
      `SELECT s.subasta_id FROM subastas s JOIN ofertas o ON o.oferta_id = s.oferta_id WHERE o.titulo_material = $1`,
      [TITULO]
    );
    expect(s, "la oferta abre su subasta").toBeTruthy();
    subastaId = s.subasta_id;
  });

  // La ventana enfocaba el título a los 50 ms aunque la persona ya estuviera en otro campo:
  // lo que escribía en la descripción terminaba pegado al título
  test("1b. Al abrir la ventana de publicar, el foco no salta si ya se eligió un campo", async () => {
    const p = pProveedor;
    await p.goto("/mercado");
    // Elige la descripción en cuanto la ventana aparece, antes de esos 50 ms
    await p.evaluate(() => {
      const observador = new MutationObserver(() => {
        const campo = document.getElementById("ofertaDescripcion");
        if (!campo) return;
        observador.disconnect();
        campo.focus();
      });
      observador.observe(document.body, { childList: true, subtree: true });
    });
    await p.click("#btn-publicar-modal");
    await expect(p.locator("#ofertaDescripcion")).toBeVisible();
    await p.waitForTimeout(300);
    await expect(p.locator("#ofertaDescripcion")).toBeFocused({ timeout: 1 });
    // Si no se eligió ninguno, empieza en el título
    await p.reload();
    await p.click("#btn-publicar-modal");
    await expect(p.locator("#ofertaTitulo")).toBeFocused();
  });

  // El proveedor está en León y el comprador en Managua (pruebas/api/semilla.mjs)
  test("1c. La distancia se mide desde quien mira y la insignia sale solo si lo verificaron", async ({ browser }) => {
    const p = pComprador1;
    const tarjeta = p.locator(".listing-card", { hasText: TITULO });
    await p.goto("/mercado");
    await expect(tarjeta.locator(".listing-distancia")).toHaveText("A unos 76 km en línea recta");
    await expect(tarjeta.locator(".badge-verified")).toHaveCount(0);
    await expect(p.locator("#aviso-ubicacion")).toBeVisible();

    // Con 30 km ya no aparece
    await p.locator("#range-km").fill("30");
    await expect(p.locator("#contenedor-ofertas")).toContainText("a 30 km o menos de ti");

    // Marca su punto con el mapa (sin el ratón) y queda guardado
    await p.goto("/perfil");
    await p.click("#btn-editar-perfil");
    await p.click("#btn-marcar-centro");
    await expect(p.locator("#ubicacion-aviso")).toContainText("Punto marcado");
    await p.click("#btn-guardar-perfil");
    await expect(p.locator("main")).toContainText("Marcada en el mapa");
    await p.goto("/mercado");
    await expect(tarjeta).toBeVisible();
    await expect(p.locator("#aviso-ubicacion")).toHaveCount(0);

    // El admin verifica al proveedor
    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await admin.goto("/admin");
    await admin.click(`[data-verificar="${proveedor.id}"]`);
    await ventana(admin).getByRole("button", { name: "Verificar" }).click();
    await expect(admin.locator(`[data-verificar="${proveedor.id}"]`)).toHaveAttribute("aria-label", "Quitar la verificación");
    await p.reload();
    await expect(tarjeta.locator(".badge-verified")).toBeVisible();
  });

  test("1d. Compra directa: publicar sin subasta, solicitar, aceptar y completar", async () => {
    const titulo = `Suela directa E2E ${sufijo()}`;
    const v = pProveedor;
    await v.goto("/mercado");
    await v.click("#btn-publicar-modal");
    await v.fill("#ofertaTitulo", titulo);
    await v.fill("#ofertaPrecio", "19.99");
    await v.fill("#ofertaUnidad", "por par");
    await v.selectOption("#ofertaCategoria", { index: 1 });
    await v.uncheck("#ofertaSubasta");
    await v.click("#btnGuardarOferta");
    await expect(v.locator("#modalOferta")).toBeHidden({ timeout: 20_000 });
    const tarjetaDe = (p: Page) => p.locator(".listing-card", { hasText: titulo });
    await expect(tarjetaDe(v)).toBeVisible();
    await expect(tarjetaDe(v).locator("[data-comprar]")).toHaveCount(0); // no compra lo suyo
    const subastas = await q(`SELECT 1 FROM subastas s JOIN ofertas o USING (oferta_id) WHERE o.titulo_material = $1`, [titulo]);
    expect(subastas).toHaveLength(0);

    // El comprador la solicita
    const c = pComprador1;
    await c.goto("/mercado");
    await tarjetaDe(c).locator("[data-comprar]").click();
    await expect(c.locator("#compraCantidad")).toBeFocused();
    await c.fill("#compraCantidad", "0");
    await c.click("#btnEnviarCompra");
    await expect(c.locator("#compraError")).toContainText("mayor que 0");
    await c.fill("#compraCantidad", "3");
    await expect(c.locator("#compraTotal")).toHaveText(/59[.,]97/);
    await c.click("#btnEnviarCompra");
    await expect(c.locator("#modalCompra")).toContainText("Solicitud enviada");
    await c.click("#modalCompra >> text=Ver mis compras");
    const trato = (p: Page) => p.locator("[data-trato]", { hasText: titulo });
    await expect(trato(c)).toContainText("Pendiente");
    await expect(trato(c)).not.toContainText("Comprobante");
    await expect(trato(c).getByRole("button")).toHaveText(["Retirar solicitud"]);

    // El proveedor la acepta y el comprador la completa
    await v.goto("/dashboard");
    await trato(v).getByRole("button", { name: "Aceptar solicitud" }).click();
    await expect(trato(v)).toContainText("En proceso");
    await c.reload();
    await trato(c).getByRole("button", { name: "Marcar completado" }).click();
    await ventana(c).getByRole("button", { name: "Sí, marcar completado" }).click();
    // Falta que el proveedor lo confirme
    await expect(trato(c).locator("[data-confirmacion]")).toContainText("Esperando que");
    await expect(trato(c).locator(".estado-trato")).toContainText("En proceso");
    await v.reload();
    await trato(v).getByRole("button", { name: "Confirmar completado" }).click();
    await ventana(v).getByRole("button", { name: "Sí, confirmar" }).click();
    await expect(trato(v).locator(".estado-trato")).toContainText("Completado");
    await c.reload();
    await expect(trato(c)).toContainText("Completado");
    const enlace = await trato(c).getByRole("link", { name: "Comprobante" }).getAttribute("href");
    await c.goto(enlace!);
    await expect(c.locator("article.hoja")).toContainText("Compra directa · Cantidad: 3 (por par)");
  });

  test("2. Dos emprendedores pujan y el segundo supera al primero", async () => {
    for (const [p, monto] of [
      [pComprador1, 550],
      [pComprador2, 600],
    ] as const) {
      await p.goto("/mercado#tab-auctions");
      const campo = p.locator(`#subasta-input-${subastaId}`);
      await expect(campo).toBeVisible();
      await campo.fill(String(monto));
      await p.locator(`.auction-card:has(#subasta-input-${subastaId}) button.cta`).click();
      await expect(p.locator(`#subasta-val-${subastaId}`)).toContainText(String(monto));
    }
    // Una puja que no supera la actual se rechaza sin llegar al servidor
    const p = pComprador1;
    await p.goto("/mercado#tab-auctions");
    await p.locator(`#subasta-input-${subastaId}`).fill("580");
    await p.locator(`.auction-card:has(#subasta-input-${subastaId}) button.cta`).click();
    await expect(p.locator("#avisos [role=alert]")).toContainText("mayor al precio actual");
    // El proveedor no puede pujar en su propio lote
    await pProveedor.goto("/mercado#tab-auctions");
    await expect(pProveedor.locator(`#subasta-input-${subastaId}`)).toBeDisabled();
  });

  test("3. Cierra la subasta: trato, entrega completada, calificación y comprobante", async ({ browser }) => {
    // Se vence la subasta y el admin la cierra (lo mismo que hace el cron)
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [subastaId]);
    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    const cierre = await admin.evaluate(async () => (await fetch("/api/admin/subastas/cerrar-vencidas", { method: "POST" })).status);
    expect(cierre).toBe(200);

    // El ganador ve el trato en su dashboard
    await pComprador2.goto("/dashboard");
    const trato = pComprador2.locator("[data-trato]", { hasText: TITULO });
    await expect(trato).toContainText(TITULO);
    await expect(trato).toContainText("Pendiente");

    // El proveedor lo marca como completado; el ganador primero dice que falta algo y después confirma
    await pProveedor.goto("/dashboard");
    const tratoVendido = pProveedor.locator("[data-trato]", { hasText: TITULO });
    await tratoVendido.getByRole("button", { name: "Completado", exact: true }).click();
    await ventana(pProveedor).getByRole("button", { name: "Sí, marcar completado" }).click();
    await expect(tratoVendido.locator("[data-confirmacion]")).toContainText("Esperando que");
    await pComprador2.reload();
    await expect(trato.locator("[data-confirmacion]")).toContainText("lo marcó como completado");
    await trato.getByRole("button", { name: "Falta algo" }).click();
    await ventana(pComprador2).getByRole("button", { name: "Avisar" }).click();
    await expect(ventana(pComprador2)).toContainText("Escribí al menos 5 caracteres.");
    await ventana(pComprador2).getByLabel("Qué falta (lo verá la otra parte)").fill("Falta la factura");
    await ventana(pComprador2).getByRole("button", { name: "Avisar" }).click();
    await expect(pComprador2.locator(".aviso", { hasText: "todavía falta algo" })).toBeVisible();
    await expect(trato.locator("[data-confirmacion]")).toHaveCount(0);
    await pProveedor.reload();
    await tratoVendido.getByRole("button", { name: "Completado", exact: true }).click();
    await ventana(pProveedor).getByRole("button", { name: "Sí, marcar completado" }).click();
    await pComprador2.reload();
    await trato.getByRole("button", { name: "Confirmar completado" }).click();
    await ventana(pComprador2).getByRole("button", { name: "Sí, confirmar" }).click();
    await expect(trato.locator(".estado-trato")).toContainText("Completado");

    // El ganador califica con 5 estrellas y un comentario; sin estrellas no se envía
    await pComprador2.reload();
    await trato.getByRole("button", { name: "Calificar" }).click();
    const calificar = ventana(pComprador2);
    await calificar.getByRole("button", { name: "Enviar calificación" }).click();
    await expect(calificar).toContainText("Elegí de 1 a 5 estrellas");
    await calificar.getByRole("radio", { name: "4 estrellas" }).check();
    await expect(calificar.locator(".ventana-estrellas label > [aria-hidden]")).toHaveText(["★", "★", "★", "★", "☆"]);
    await calificar.getByRole("radio", { name: "5 estrellas" }).check();
    await calificar.getByLabel("Comentario").fill("Todo excelente");
    await calificar.getByRole("button", { name: "Enviar calificación" }).click();
    await expect(pComprador2.locator(".trato-calificacion").first()).toContainText("Tu calificación");
    const [c] = await q<{ puntuacion: number; comentario: string }>(
      `SELECT c.puntuacion, c.comentario FROM calificaciones c JOIN tratos_cerrados t ON t.trato_id = c.trato_id WHERE t.tipo_origen = 'Subasta' AND t.origen_id = $1`,
      [subastaId]
    );
    expect(c).toEqual({ puntuacion: 5, comentario: "Todo excelente" });

    // Comprobante para imprimir
    const [t] = await q<{ trato_id: number }>(`SELECT trato_id FROM tratos_cerrados WHERE tipo_origen = 'Subasta' AND origen_id = $1`, [subastaId]);
    await pComprador2.goto(`/comprobante?trato=${t.trato_id}`);
    await expect(pComprador2.locator("body")).toContainText(/EL-\d+/);
    await expect(pComprador2.locator("body")).toContainText("600");
  });

  test("4. Comprador y proveedor se escriben por el chat", async () => {
    const texto = "¿Tienen el mismo cuero en negro?";
    await pComprador1.goto(`/chat?contacto=${proveedor.id}`);
    await expect(pComprador1.locator("#chat-vendor-name")).toContainText(proveedor.nombre);
    await pComprador1.fill("#chat-text", texto);
    await pComprador1.click(".chat-send");
    await expect(pComprador1.locator("#chat-msgs")).toContainText(texto);

    // Al proveedor le aparece (sin tiempo real, la conversación se consulta cada 2 s)
    await pProveedor.goto(`/chat?contacto=${comprador1.id}`);
    await expect(pProveedor.locator("#chat-msgs")).toContainText(texto, { timeout: 15_000 });
    await pProveedor.fill("#chat-text", "Sí, también en negro.");
    await pProveedor.click(".chat-send");
    await expect(pComprador1.locator("#chat-msgs")).toContainText("también en negro", { timeout: 15_000 });
  });

  test("5. El emprendedor edita su perfil", async () => {
    const p = pComprador1;
    await p.goto("/perfil");
    await p.click("#btn-editar-perfil");
    await expect(p.locator("#form-perfil")).toBeVisible();
    await expect(p.locator("#perfil-nombre")).toHaveValue(comprador1.nombre);
    await p.fill("#perfil-nombreMarca", "Pasos Firmes E2E");
    await p.selectOption("#perfil-departamento", "Granada");
    await p.fill("#perfil-capacidadProduccionMensual", "250");
    await p.click("#btn-guardar-perfil");
    // Vuelve a la vista de lectura con los datos nuevos (armada otra vez en el servidor)
    await expect(p.locator("#form-perfil")).toBeHidden();
    await expect(p.locator("main")).toContainText("Pasos Firmes E2E");
    await expect(p.locator("main")).toContainText("Granada");
    await expect(p.locator("main")).toContainText("250 pares/mes");
    // Un dato inválido no se guarda y se explica por qué
    await p.click("#btn-editar-perfil");
    await p.fill("#perfil-telefono", "llámame");
    await p.click("#btn-guardar-perfil");
    await expect(p.locator(".perfil-error")).toContainText("teléfono válido");
    const [fila] = await q<{ telefono_whatsapp: string }>(`SELECT telefono_whatsapp FROM perfiles_usuarios WHERE usuario_id = $1`, [comprador1.id]);
    expect(fila.telefono_whatsapp).toBe("88880000");
  });
});
