// ==========================================================================
// CUENTA Y PRIVACIDAD: páginas legales, descargar mis datos y eliminar mi cuenta
// ==========================================================================
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CLAVE, cerrarBase, crearCuenta, entrar, q } from "./ayudas";

test.describe.serial("Cuenta y privacidad", () => {
  test.afterAll(cerrarBase);

  test("los términos y la privacidad se abren desde el registro sin perder lo escrito", async ({ page }) => {
    await page.goto("/unirse");
    await page.fill("#nombreNegocio", "Taller a medias");
    const [otra] = await Promise.all([page.waitForEvent("popup"), page.click(".acepta-terminos a[href='/privacidad']")]);
    await expect(otra.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
    await otra.locator("footer").getByRole("link", { name: "Términos" }).click();
    await expect(otra.getByRole("heading", { level: 1 })).toHaveText("Términos y condiciones");
    await expect(page.locator("#nombreNegocio")).toHaveValue("Taller a medias");
    await expect(page.locator("#acepta")).not.toBeChecked();
  });

  test("descargar mis datos baja un archivo con mi cuenta", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Descarga", 1);
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    const [archivo] = await Promise.all([p.waitForEvent("download"), p.click("#btn-descargar-datos")]);
    expect(archivo.suggestedFilename()).toBe("mis-datos-entrelazados.json");
    expect(JSON.parse(readFileSync(await archivo.path(), "utf8")).cuenta.correo).toBe(cuenta.email);
    await p.context().close();
  });

  test("eliminar mi cuenta: cancelar, trato abierto, contraseña equivocada y eliminar", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Despedida", 1);
    const proveedor = await crearCuenta("Proveedor", "Curtiembre Despedida", 2);
    const [{ trato_id: trato }] = await q<{ trato_id: number }>(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, descripcion_resumen, monto_total, estado_trato)
       VALUES ($1, $2, 'AcuerdoDirecto', 'Trato de despedida', 100, 'Pendiente') RETURNING trato_id`,
      [proveedor.id, cuenta.id]
    );
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    const abrir = p.locator("#btn-eliminar-cuenta");
    const campo = p.locator("#eliminar-contrasena");
    const enviar = p.locator("#form-eliminar-cuenta button[type=submit]");

    await abrir.click();
    await expect(p.locator("#titulo-eliminar")).toBeFocused();
    await p.locator("#form-eliminar-cuenta").getByRole("button", { name: "Cancelar" }).click();
    await expect(abrir).toBeFocused();

    await abrir.click();
    await campo.fill("no-es-esta");
    await enviar.click();
    await expect(p.locator("#eliminar-contrasena-error")).toContainText("no es correcta");
    await expect(campo).toBeFocused();
    await campo.fill(CLAVE);
    await enviar.click();
    await expect(p.locator("#general-error")).toContainText("1 trato abierto");

    await q(`UPDATE tratos_cerrados SET estado_trato = 'Completado' WHERE trato_id = $1`, [trato]);
    await enviar.click();
    await p.waitForURL((u) => u.pathname === "/");
    await expect(p.locator("#avisos [role=status]")).toContainText("Tu cuenta se eliminó");
    expect(await p.evaluate(() => localStorage.getItem("userEmail"))).toBeNull();
    await p.goto("/perfil");
    await expect(p).toHaveURL(/\/login/);
    const [fila] = await q(`SELECT nombre_razon_social AS nombre FROM perfiles_usuarios WHERE usuario_id = $1`, [cuenta.id]);
    expect(fila.nombre).toBe("Cuenta eliminada");
    await p.context().close();
  });
});
