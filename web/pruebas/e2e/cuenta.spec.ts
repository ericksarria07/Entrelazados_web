// ==========================================================================
// CUENTA Y PRIVACIDAD: páginas legales, aceptar los términos, descargar mis datos y eliminar mi cuenta
// ==========================================================================
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { CLAVE, cerrarBase, crearCuenta, entrar, q } from "./ayudas";

test.describe.serial("Cuenta y privacidad", () => {
  test.afterAll(cerrarBase);

  test("los términos y la privacidad se abren desde el registro sin perder lo escrito", async ({ page }) => {
    await page.goto("/unirse");
    // Primero se elige el perfil (pantalla 1); después aparecen los campos
    await page.click("#optProveedor");
    await page.fill("#nombreNegocio", "Taller a medias");
    const [otra] = await Promise.all([page.waitForEvent("popup"), page.click(".acepta-terminos a[href='/privacidad']")]);
    await expect(otra.getByRole("heading", { level: 1 })).toHaveText("Política de privacidad");
    await otra.locator("footer").getByRole("link", { name: "Términos" }).click();
    await expect(otra.getByRole("heading", { level: 1 })).toHaveText("Términos y condiciones");
    await expect(page.locator("#nombreNegocio")).toHaveValue("Taller a medias");
    await expect(page.locator("#acepta")).not.toBeChecked();
  });

  test("una cuenta anterior acepta los términos una vez y llega a la página que abrió", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Anterior", 1);
    await q(`UPDATE usuarios SET terminos_version = NULL, terminos_aceptados_en = NULL WHERE usuario_id = $1`, [cuenta.id]);
    const p = await entrar(browser, cuenta);
    const titulo = p.getByRole("heading", { level: 1 });
    const enviar = p.locator("#form-aceptar-terminos button[type=submit]");
    await p.goto("/mercado?q=cuero");
    await expect(titulo).toHaveText("Antes de seguir, aceptá los términos");

    await enviar.click();
    await expect(p.locator("#acepta-error")).toBeVisible();
    await expect(p.locator("#acepta")).toBeFocused();
    const [otra] = await Promise.all([p.waitForEvent("popup"), p.click("#form-aceptar-terminos a[href='/terminos']")]);
    await expect(otra.getByRole("heading", { level: 1 })).toHaveText("Términos y condiciones");
    await otra.close();

    await p.check("#acepta");
    await enviar.click();
    await expect(p.locator("#form-aceptar-terminos")).toHaveCount(0);
    await expect(p).toHaveURL(/\/mercado\?q=cuero$/);
    await p.goto("/perfil");
    await expect(p.locator("#profile-nombre")).toHaveText("Taller Anterior");

    // Cuando cambian los términos se pide otra vez, y se puede salir sin aceptar
    await q(`UPDATE usuarios SET terminos_version = '2020-01-01' WHERE usuario_id = $1`, [cuenta.id]);
    await p.goto("/chat");
    await expect(titulo).toHaveText("Cambiamos los términos");
    await p.click("#btn-salir");
    await p.waitForURL(/\/login/);
    await p.context().close();
  });

  test("quien no acepta los términos puede eliminar su cuenta desde esa pantalla", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Sin Aceptar", 1);
    await q(`UPDATE usuarios SET terminos_version = NULL WHERE usuario_id = $1`, [cuenta.id]);
    const p = await entrar(browser, cuenta);
    await expect(p.locator("#form-aceptar-terminos")).toBeVisible();
    await p.click("#btn-eliminar-cuenta");
    await p.fill("#eliminar-contrasena", CLAVE);
    await p.click("#form-eliminar-cuenta button[type=submit]");
    await p.waitForURL((u) => u.pathname === "/");
    const [fila] = await q(`SELECT eliminada_en FROM usuarios WHERE usuario_id = $1`, [cuenta.id]);
    expect(fila.eliminada_en).not.toBeNull();
    await p.context().close();
  });

  test("cambiar la contraseña cierra las otras sesiones y deja esta abierta", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Llave", 1);
    const otra = await entrar(browser, cuenta);
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    await p.click("#btn-cambiar-clave");
    await expect(p.locator("#clave-actual")).toBeFocused();
    // Los errores quedan junto a su campo y el foco va al primero
    await p.fill("#clave-nueva", "corta");
    await p.click("#form-cambiar-clave button[type=submit]");
    await expect(p.locator("#clave-actual")).toBeFocused();
    await expect(p.locator("#clave-nueva-error")).toContainText("al menos 8");
    await p.fill("#clave-actual", "equivocada");
    await p.fill("#clave-nueva", "Nueva-Clave-E2e9");
    await p.fill("#clave-repetir", "Nueva-Clave-E2e9");
    await p.click("#form-cambiar-clave button[type=submit]");
    await expect(p.locator("#clave-actual-error")).toContainText("no es correcta");
    await p.fill("#clave-actual", CLAVE);
    await p.click("#form-cambiar-clave button[type=submit]");
    await expect(p.locator(".aviso")).toContainText("Cambiaste tu contraseña");
    await expect(p.locator("#btn-cambiar-clave")).toBeFocused();
    // Esta sesión sigue; la del otro navegador se cerró
    await p.reload();
    await expect(p).toHaveURL(/\/perfil/);
    await otra.goto("/perfil");
    await expect(otra).toHaveURL(/\/login/);
    await otra.context().close();
    await p.context().close();
  });

  test("poner, ver y quitar la foto de perfil", async ({ browser }) => {
    const cuenta = await crearCuenta("Proveedor", "Curtiembre Retrato", 1);
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    // PNG de 40×30: el navegador la recorta cuadrada y la reduce antes de subirla
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAACgAAAAeCAIAAADRv8uKAAAAK0lEQVR4nO3NMQ0AAAgDsClBCTrRiww4mvRvputExGKxWCwWi8VisVj8N14nQmU9bMSkgwAAAABJRU5ErkJggg==",
      "base64"
    );
    await p.setInputFiles("#foto-perfil-archivo", { name: "yo.png", mimeType: "image/png", buffer: png });
    await expect(p.locator(".aviso", { hasText: "Guardamos tu foto de perfil" })).toBeVisible();
    await expect(p.getByRole("img", { name: /Foto de perfil de Curtiembre Retrato/ })).toBeVisible();
    await p.goto(`/perfil-publico?id=${cuenta.id}`);
    await expect(p.getByRole("img", { name: /Foto de perfil de Curtiembre Retrato/ })).toBeVisible();
    await p.goto("/perfil");
    await p.click("#btn-quitar-foto");
    await p.getByRole("button", { name: "Quitar", exact: true }).last().click();
    await expect(p.locator(".aviso", { hasText: "Quitamos tu foto de perfil" })).toBeVisible();
    await expect(p.locator("#avatar-icon")).toBeAttached();
    await p.context().close();
  });

  test("apagar el correo por mensajes sin leer se guarda", async ({ browser }) => {
    const cuenta = await crearCuenta("Emprendedor", "Taller Avisos Correo", 1);
    const p = await entrar(browser, cuenta);
    await p.goto("/perfil");
    const casilla = p.getByRole("checkbox", { name: /Avisarme por correo si tengo mensajes sin leer/ });
    await expect(casilla).toBeChecked();
    await casilla.uncheck();
    await expect(p.locator(".aviso", { hasText: "Ya no te avisaremos" })).toBeVisible();
    await expect.poll(async () => (await q<{ a: boolean }>("SELECT avisos_chat_correo AS a FROM usuarios WHERE usuario_id = $1", [cuenta.id]))[0].a).toBe(false);
    await p.reload();
    await expect(casilla).not.toBeChecked();
    await p.context().close();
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
