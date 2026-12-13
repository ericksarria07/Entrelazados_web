// ==========================================================================
// SUSPENDER CON MOTIVO: el admin suspende desde «Gestión de usuarios» con el motivo y los días; la
// persona, con la sesión abierta, vuelve al login y ve el motivo (PanelAdmin.tsx, lib/suspension.ts)
// ==========================================================================
import { expect, test, type Page } from "@playwright/test";
import { CLAVE, type Cuenta, cerrarBase, crearCuenta, entrar, q, ventana } from "./ayudas";

test.describe.serial("Suspender con motivo", () => {
  let cuenta: Cuenta;
  let pu: Page;
  const motivo = "Vendió material distinto al publicado";

  test.beforeAll(async ({ browser }) => {
    cuenta = await crearCuenta("Emprendedor", "Taller Por Suspender", 1);
    pu = await entrar(browser, cuenta);
  });
  test.afterAll(async () => {
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo', motivo_suspension = NULL, suspendida_en = NULL, suspendida_hasta = NULL WHERE usuario_id = $1`, [
      cuenta.id,
    ]);
    await pu?.context().close();
    await cerrarBase();
  });

  test("el admin suspende con motivo y la persona lo ve al volver al login", async ({ browser }) => {
    await pu.goto("/perfil");
    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await admin.goto("/admin");
    await admin.fill("#buscarUsuario", cuenta.email);
    const selector = admin.locator(`select[aria-label="Cambiar estado del usuario #${cuenta.id}"]`);
    await expect(admin.locator("#tabla-usuarios-body tr")).toHaveCount(1);
    await selector.selectOption("Suspendido");

    const v = ventana(admin);
    await expect(v.getByRole("heading")).toHaveText(`¿Suspender la cuenta de ${cuenta.nombre}?`);
    // Sin motivo no se manda: el error queda junto al campo
    await v.getByRole("button", { name: "Suspender" }).click();
    await expect(v).toContainText("Escribe al menos 10 caracteres.");
    await expect(admin.locator("#ventana-campo")).toBeFocused();
    await v.getByLabel("Motivo (lo verá la persona)").fill(motivo);
    await v.getByLabel("Duración").selectOption({ label: "7 días" });
    await v.getByRole("button", { name: "Suspender" }).click();
    await expect(v).toBeHidden();
    await expect(admin.locator(".aviso", { hasText: "Cuenta suspendida hasta el" })).toBeVisible();
    await expect(admin.locator(`[data-motivo-suspension="${cuenta.id}"]`)).toContainText(motivo);
    await expect(admin.locator(`[data-motivo-suspension="${cuenta.id}"]`)).toContainText("hasta el");
    const [fila] = await q<{ dias: number }>(
      `SELECT round(extract(epoch FROM suspendida_hasta - suspendida_en) / 86400)::int AS dias FROM usuarios WHERE usuario_id = $1`,
      [cuenta.id]
    );
    expect(fila.dias).toBe(7);
    await admin.context().close();

    // Con la sesión abierta: la siguiente petición la lleva al login, con el motivo
    await pu.locator("#btn-descargar-datos").click();
    await pu.waitForURL(/\/login/);
    await expect(pu.locator(".aviso.error", { hasText: motivo })).toBeVisible();
    // Y si intenta entrar, el formulario dice el motivo y hasta cuándo
    await pu.fill("#login-email", cuenta.email);
    await pu.fill("#login-password", CLAVE);
    await pu.click("#btn-submit-login");
    await expect(pu.getByText(/Tu cuenta está suspendida: Vendió material distinto al publicado\. La suspensión termina el/).first()).toBeVisible();
  });
});
