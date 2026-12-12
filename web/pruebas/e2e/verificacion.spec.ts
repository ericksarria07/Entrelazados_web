// ==========================================================================
// VERIFICACIÓN CON DOCUMENTOS: el proveedor manda su cédula o RUC y una selfie desde Mi perfil,
// la administración lo rechaza con un motivo, el proveedor manda otra vez y queda verificado
// (perfil/_componentes/Verificacion.tsx, admin/_componentes/Verificaciones.tsx, lib/verificacion.ts)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, ventana } from "./ayudas";

// Imágenes de prueba generadas (nunca documentos reales): 40×30 de un color
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAK0lEQVR4nO3NMQ0AAAgDsClBCTrRiww4mvRvputExGKxWCwWi8VisVj8N14nQmU9bMSkgwAAAABJRU5ErkJggg==",
  "base64"
);
const archivo = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });

test.describe.serial("Verificación con documentos", () => {
  let proveedor: Cuenta;
  let pp: Page;

  test.beforeAll(async ({ browser }) => {
    proveedor = await crearCuenta("Proveedor", "Curtiembre Por Verificar", 3);
    pp = await entrar(browser, proveedor);
  });
  test.afterAll(async () => {
    await pp?.context().close();
    await cerrarBase();
  });

  async function mandarDocumentos() {
    await pp.click("#btn-abrir-verificacion");
    await pp.setInputFiles("#doc-identidad", archivo("cedula-de-prueba.png"));
    await pp.setInputFiles("#doc-selfie", archivo("selfie-de-prueba.png"));
    await expect(pp.getByAltText("Vista previa: Foto de tu cédula o RUC")).toBeVisible();
    await pp.click("#btn-enviar-verificacion");
    await expect(pp.locator(".aviso")).toContainText("Recibimos tus documentos");
    await expect(pp.locator("#estado-verificacion")).toHaveText("En revisión");
  }

  async function revisarEnPanel(browser: import("@playwright/test").Browser, aprobar: boolean) {
    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await admin.goto("/admin#verificaciones");
    const fila = admin.locator(`#verificaciones [data-verificacion="${proveedor.id}"]`);
    await expect(fila).toContainText(proveedor.nombre);
    // Las dos fotos llegan por la ruta con sesión
    for (const img of await fila.locator("img").all()) {
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    }
    if (aprobar) {
      await fila.getByRole("button", { name: "Verificar" }).click();
      await ventana(admin).getByRole("button", { name: "Verificar" }).click();
    } else {
      await fila.getByRole("button", { name: "Rechazar" }).click();
      await ventana(admin).getByLabel("Motivo").fill("La foto de la cédula está borrosa.");
      await ventana(admin).getByRole("button", { name: "Rechazar" }).click();
    }
    await expect(fila).toHaveCount(0);
    await admin.context().close();
  }

  test("mandar documentos, rechazo con motivo, volver a mandar y quedar verificado", async ({ browser }) => {
    await pp.goto("/perfil");
    await expect(pp.locator("#estado-verificacion")).toHaveText("Sin enviar");
    await expect(pp.locator("#verificacion")).toContainText("opcional");

    // Sin fotos: el error se anuncia y no se manda nada
    await pp.click("#btn-abrir-verificacion");
    await pp.click("#btn-enviar-verificacion");
    await expect(pp.locator("#error-verificacion")).toContainText("Elige las dos fotos");
    await pp.getByRole("button", { name: "Cancelar" }).click();

    await mandarDocumentos();
    await expect(pp.locator("#btn-abrir-verificacion")).toHaveCount(0);

    await revisarEnPanel(browser, false);
    await pp.reload();
    await expect(pp.locator("#estado-verificacion")).toHaveText("Rechazado");
    await expect(pp.locator("#verificacion")).toContainText("La foto de la cédula está borrosa.");
    await expect(pp.locator("#btn-abrir-verificacion")).toHaveText(/Mandar otra vez/);

    await mandarDocumentos();
    await revisarEnPanel(browser, true);
    await pp.reload();
    await expect(pp.locator("#estado-verificacion")).toHaveText("Verificado");
    const [v] = await q<{ estado_final: string }>(`SELECT estado_final FROM verificaciones_antifraude WHERE usuario_id = $1`, [proveedor.id]);
    expect(v.estado_final).toBe("Verificado");
  });

  test("un emprendedor no ve la verificación", async ({ browser }) => {
    const emprendedor = await crearCuenta("Emprendedor", "Taller Sin Insignia", 1);
    const pe = await entrar(browser, emprendedor);
    await pe.goto("/perfil");
    await expect(pe.locator("#section-emprendedor")).toBeVisible();
    await expect(pe.locator("#verificacion")).toHaveCount(0);
    await pe.context().close();
  });
});
