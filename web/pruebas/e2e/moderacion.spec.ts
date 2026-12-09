// ==========================================================================
// DENUNCIAR Y BLOQUEAR: denunciar una publicación y cerrarla en /admin; bloquear y
// desbloquear en el chat con dos personas (componentes/sitio/Denunciar.tsx, lib/bloqueos.ts)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo, ventana } from "./ayudas";

test.describe.serial("Denunciar y bloquear", () => {
  let proveedor: Cuenta;
  let comprador: Cuenta;
  let pp: Page;
  let pc: Page;
  const titulo = `Cuero dudoso ${sufijo()}`;
  let ofertaId: number;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Denunciada", 2);
    comprador = await crearCuenta("Emprendedor", "Taller Atento", 1);
    [{ oferta_id: ofertaId }] = await q<{ oferta_id: number }>(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       SELECT $1, $2, min(categoria_id), 100, 'por pie²', 0 FROM categorias_materiales RETURNING oferta_id`,
      [proveedor.id, titulo]
    );
    await q(`INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, 'Hola, ¿tienes cuero?')`, [comprador.id, proveedor.id]);
    pp = await entrar(browser, proveedor);
    pc = await entrar(browser, comprador);
  });
  test.afterAll(async () => {
    await q(`DELETE FROM ofertas WHERE proveedor_id = $1`, [proveedor.id]);
    await pp?.context().close();
    await pc?.context().close();
    await cerrarBase();
  });

  test("denunciar una publicación y revisarla en el panel", async ({ browser }) => {
    await pc.goto(`/mercado?oferta=${ofertaId}`);
    const tarjeta = pc.locator(".listing-card", { hasText: titulo });
    await tarjeta.locator('[data-denunciar="Publicacion"]').click();
    const v = ventana(pc);
    await expect(v.getByRole("heading")).toHaveText(`Denunciar «${titulo}»`);
    // Sin motivo: el error queda junto al campo y el foco va a la primera opción
    await v.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(v).toContainText("Elige un motivo.");
    await expect(pc.locator("#denunciaMotivo")).toBeFocused();
    await v.getByLabel("Otro motivo").check();
    await v.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(pc.locator("#denunciaDetalle")).toBeFocused();
    await expect(v).toContainText("Cuéntanos qué pasó.");
    await pc.fill("#denunciaDetalle", "Las fotos son de otra tienda");
    await v.getByRole("button", { name: "Enviar denuncia" }).click();
    await expect(v).toBeHidden();
    await expect(pc.locator(".aviso")).toContainText("Recibimos tu denuncia");
    // El foco vuelve al botón que la abrió
    await expect(tarjeta.locator('[data-denunciar="Publicacion"]')).toBeFocused();
    // En su propia publicación no sale el botón
    await pp.goto(`/mercado?oferta=${ofertaId}`);
    await expect(pp.locator(".listing-card", { hasText: titulo })).toBeVisible();
    await expect(pp.locator('[data-denunciar="Publicacion"]')).toHaveCount(0);

    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await admin.goto("/admin");
    const denuncia = admin.locator("#denuncias .denuncia", { hasText: "Las fotos son de otra tienda" });
    await expect(denuncia).toContainText("Publicación · Otro motivo");
    await expect(denuncia).toContainText(proveedor.nombre);
    await denuncia.getByText("Ver lo denunciado").click();
    await expect(denuncia.locator(".denuncia-copia")).toContainText(titulo);
    await denuncia.getByRole("button", { name: "Resuelta" }).click();
    await ventana(admin).getByLabel("Nota interna (opcional)").fill("Se le pidió cambiar las fotos");
    await ventana(admin).getByRole("button", { name: "Marcar como resuelta" }).click();
    await expect(denuncia).toContainText("Nota: Se le pidió cambiar las fotos");
    await expect(denuncia.getByRole("button", { name: "Resuelta" })).toHaveCount(0);
    await admin.context().close();
    const [aviso] = await q<{ mensaje: string }>(`SELECT mensaje FROM notificaciones WHERE usuario_id = $1 AND tipo = 'DenunciaRevisada'`, [comprador.id]);
    expect(aviso?.mensaje).not.toContain("cambiar las fotos");
  });

  test("bloquear y desbloquear en el chat", async () => {
    await pc.goto(`/chat?contacto=${proveedor.id}`);
    await expect(pc.locator("#chat-vendor-name")).toHaveText(proveedor.nombre);
    await pc.click("#btn-bloquear");
    await expect(ventana(pc)).toContainText(`¿Bloquear a ${proveedor.nombre}?`);
    await ventana(pc).getByRole("button", { name: "Bloquear" }).click();
    await expect(pc.locator(".chat-bloqueada")).toContainText("Bloqueaste a esta persona.");
    await expect(pc.locator("#btn-desbloquear")).toBeFocused();
    await expect(pc.locator("#chat-text")).toHaveCount(0);

    // La otra persona no ve nada distinto hasta que intenta escribir
    await pp.goto(`/chat?contacto=${comprador.id}`);
    await pp.fill("#chat-text", "¿Sigues interesado?");
    await pp.press("#chat-text", "Enter");
    await expect(pp.locator(".aviso.error")).toContainText("No puedes hacer esto con esta persona.");
    await expect(pp.locator("#chat-text")).toHaveValue("¿Sigues interesado?");

    // Al recargar sigue bloqueada, y desde el perfil público también se ve
    await pc.goto(`/perfil-publico?id=${proveedor.id}`);
    await expect(pc.locator("#btn-bloquear-perfil")).toHaveText("Desbloquear");
    await pc.goto(`/chat?contacto=${proveedor.id}`);
    await pc.click("#btn-desbloquear");
    await expect(pc.locator("#chat-text")).toBeFocused();
    await pp.press("#chat-text", "Enter");
    await expect(pp.locator("#chat-msgs")).toContainText("¿Sigues interesado?", { timeout: 15_000 });
  });
});
