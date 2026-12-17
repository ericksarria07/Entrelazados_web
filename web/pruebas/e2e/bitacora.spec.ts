// ==========================================================================
// BITÁCORA DE ADMINISTRACIÓN: lo que hace el admin en el panel aparece en la sección Bitácora, se
// filtra por usuario y acción y se descarga en Excel (admin/_componentes/Bitacora.tsx, lib/bitacora.ts)
// ==========================================================================
import { expect, test } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, ventana } from "./ayudas";

test.describe.serial("Bitácora de administración", () => {
  let cuenta: Cuenta;

  test.beforeAll(async () => {
    cuenta = await crearCuenta("Emprendedor", "Taller En La Bitácora", 1);
    await q(`UPDATE usuarios SET correo_verificado = false WHERE usuario_id = $1`, [cuenta.id]);
  });
  test.afterAll(cerrarBase);

  test("una acción del panel queda en la bitácora, con filtros y Excel", async ({ browser }) => {
    const admin = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await admin.goto("/admin");
    await admin.fill("#buscarUsuario", cuenta.email);
    await expect(admin.locator("#tabla-usuarios-body tr")).toHaveCount(1);
    await admin.getByRole("button", { name: "Dar el correo por confirmado" }).click();
    await ventana(admin).getByRole("button", { name: "Confirmar correo" }).click();
    await expect(admin.locator(".aviso", { hasText: "Correo marcado como confirmado" })).toBeVisible();

    // La bitácora no se recarga sola: se filtra por la cuenta y aparece la acción
    const seccion = admin.locator("#bitacora");
    await seccion.getByLabel("Usuario (ID)").fill("abc");
    await expect(seccion.getByRole("alert")).toContainText("Escribí solo el número de la cuenta");
    await seccion.getByLabel("Usuario (ID)").fill(String(cuenta.id));
    const filas = seccion.locator("#tabla-bitacora-body tr");
    await expect(filas).toHaveCount(1);
    await expect(filas.first()).toContainText("Dio el correo por confirmado");
    await expect(filas.first()).toContainText(`${cuenta.nombre} (#${cuenta.id})`);
    await expect(filas.first()).toHaveAttribute("data-accion", "usuario_confirmar_correo");

    // Otra acción, sin registros para esta cuenta
    await seccion.getByLabel("Acción").selectOption("usuario_eliminar");
    await expect(seccion.getByText("No hay acciones registradas con esos filtros.")).toBeVisible();
    await seccion.getByRole("button", { name: "Quitar filtros" }).click();
    await expect(seccion.getByLabel("Usuario (ID)")).toHaveValue("");

    // Excel con lo que hay
    await seccion.getByLabel("Usuario (ID)").fill(String(cuenta.id));
    await expect(filas).toHaveCount(1);
    const [descarga] = await Promise.all([admin.waitForEvent("download"), seccion.getByRole("button", { name: "Descargar Excel" }).click()]);
    expect(descarga.suggestedFilename()).toMatch(/^EntreLazados_Bitacora_\d{4}-\d{2}-\d{2}\.xlsx$/);
    await admin.context().close();
  });
});
