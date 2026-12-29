// Ayudas compartidas por las pruebas E2E: crear cuentas directo en la base de pruebas
// e iniciar sesión por el formulario, cada persona en su propio navegador (contexto).
import { randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import bcrypt from "bcryptjs";
import pg from "pg";
import { codigoTotp, pasoActual } from "../../lib/dos-pasos-reglas";
import { VERSION_LEGAL } from "../../lib/legal";

export const CLAVE = "E2e-Clave123";
// Secreto TOTP del administrador de la semilla: para ellos la verificación en dos pasos es obligatoria
export const SECRETO_ADMIN = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
// Con SSL (Neon) se verifica el certificado, igual que pruebas/api/contexto.mjs
const url = (process.env.PRUEBAS_DATABASE_URL ?? "").replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full");
// La conexión se abre al usarla y se puede cerrar y volver a abrir: varios archivos de
// pruebas comparten este módulo y cada uno cierra la suya al terminar
let pool: pg.Pool | null = null;
export const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => {
  pool ??= new pg.Pool({ connectionString: url, max: 2 });
  return (await pool.query(sql, p)).rows as T[];
};
export async function cerrarBase() {
  const abierta = pool;
  pool = null;
  await abierta?.end();
}

export type Cuenta = { id: number; email: string; nombre: string };

// Distinto en cada llamada: si el CI reintenta una prueba, la base conserva lo del primer
// intento y repetir un correo (único) o un título haría fallar también el reintento
export const sufijo = () => randomUUID().slice(0, 8);

export async function crearCuenta(rol: "Proveedor" | "Emprendedor", nombre: string, depto: number): Promise<Cuenta> {
  const email = `${nombre.toLowerCase().replace(/\s+/g, ".")}.${sufijo()}@e2e.example.com`;
  const [{ usuario_id: id }] = await q<{ usuario_id: number }>(
    `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
     VALUES ($1, $2, $3, 'Activo', true, $4, now()) RETURNING usuario_id`,
    [email, bcrypt.hashSync(CLAVE, 10), rol, VERSION_LEGAL]
  );
  await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id) VALUES ($1, $2, '88880000', $3)`, [
    id,
    nombre,
    depto,
  ]);
  if (rol === "Proveedor") await q(`INSERT INTO proveedores (usuario_id, nombre_comercial) VALUES ($1, $2)`, [id, nombre]);
  else await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)`, [id, nombre]);
  return { id, email, nombre };
}

// La ventana propia que esté abierta (confirmar, escribir un motivo, calificar)
export const ventana = (pagina: Page) => pagina.locator("dialog.ventana-aviso");

// Abre un navegador nuevo, inicia sesión por el formulario y devuelve la página
export async function entrar(browser: Browser, cuenta: Cuenta | { email: string; clave: string }): Promise<Page> {
  // Las cuentas de la semilla (el administrador) nacen sin aceptar los términos
  // y sin la verificación en dos pasos, que el administrador necesita: se le pone con un secreto conocido
  // (ultimo_paso en NULL para que el código del momento sirva aunque otra prueba lo haya usado)
  if ("clave" in cuenta)
    await q(
      `UPDATE usuarios SET terminos_version = $2, dos_pasos_metodo = 'app', dos_pasos_secreto = $3, dos_pasos_ultimo_paso = NULL WHERE correo_electronico = $1`,
      [cuenta.email, VERSION_LEGAL, SECRETO_ADMIN]
    );
  const contexto = await browser.newContext();
  const pagina = await contexto.newPage();
  // El sitio usa sus propias ventanas (componentes/Avisos.tsx): una del navegador es un error
  pagina.on("dialog", (d) => {
    throw new Error(`Salió un ${d.type()} del navegador: ${d.message()}`);
  });
  // React manda la página en partes: por unos milisegundos puede haber dos copias del
  // contenido, la visible y una oculta (<div hidden id="S:1">) que borra al terminar.
  // Se espera a que no quede ninguna; si se quedara pegada, la prueba falla.
  const unaSolaCopia = () => pagina.waitForFunction(() => !document.querySelector('div[hidden][id^="S:"]'), null, { timeout: 15_000 });
  const ir = pagina.goto.bind(pagina);
  pagina.goto = async (...args) => {
    const respuesta = await ir(...args);
    await unaSolaCopia();
    return respuesta;
  };
  const recargar = pagina.reload.bind(pagina);
  pagina.reload = async (...args) => {
    const respuesta = await recargar(...args);
    await unaSolaCopia();
    return respuesta;
  };
  await pagina.goto("/login");
  await pagina.fill("#login-email", cuenta.email);
  await pagina.fill("#login-password", "clave" in cuenta ? cuenta.clave : CLAVE);
  if ("clave" in cuenta) {
    await pagina.click("#btn-submit-login");
    await pagina.fill("#login-codigo", codigoTotp(SECRETO_ADMIN, pasoActual()));
    await Promise.all([pagina.waitForURL(/\/(inicio|admin)(\?|$)/), pagina.click("#btn-enviar-codigo")]);
  } else {
    await Promise.all([pagina.waitForURL(/\/(inicio|admin)(\?|$)/), pagina.click("#btn-submit-login")]);
  }
  return pagina;
}
