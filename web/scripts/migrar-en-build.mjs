// ==========================================================================
// MIGRACIONES AUTOMÁTICAS EN EL BUILD DE VERCEL (ROADMAP 1.12)
//
//   vercel.json → "buildCommand": "npm run vercel-build"
//               = node scripts/migrar-en-build.mjs && next build
//
// Aplica las migraciones pendientes de db/migraciones (drizzle-kit migrate) ANTES
// de construir, así la versión nueva nunca queda activa con un esquema viejo:
//   production  → la base real. Si falta la conexión o la migración falla, el
//                 build falla y producción sigue con la versión anterior. Después se dan los
//                 permisos al rol de la página (scripts/permisos-app.mjs) y, si ya existe
//                 DATABASE_URL_APP, se comprueba esa conexión antes de publicar.
//   preview     → la rama de Neon de esa vista previa (integración Neon ↔ Vercel).
//                 Esa rama nace como copia de producción: antes de migrar se VACÍA y después
//                 se llena con datos inventados (scripts/datos-inventados.mjs), en cada build.
//                 Si no se puede comprobar que es la rama de una vista previa, no se borra
//                 nada y el build falla (scripts/vista-previa-reglas.mjs): una vista previa
//                 nunca se publica con datos reales.
//                 Si la vista previa no tiene base, solo avisa y sigue.
// Las migraciones tienen que ser compatibles hacia atrás (ver README) para que
// un rollback a la versión anterior siga funcionando con el esquema nuevo.
// ==========================================================================
import { spawnSync } from "node:child_process";
import pg from "pg";
import { sembrarVistaPrevia } from "./datos-inventados.mjs";
import { ROL_APP, darPermisos, existeRol, revisarPermisos } from "./permisos-app.mjs";
import { motivoParaNoVaciar } from "./vista-previa-reglas.mjs";

const entorno = process.env.VERCEL_ENV || "local";
const urlDirecta = (process.env.DATABASE_URL_UNPOOLED ?? "").trim();
const urlApp = (process.env.DATABASE_URL ?? "").trim();
const urlLimitada = (process.env.DATABASE_URL_APP ?? "").trim();
const hayConexion = Boolean(urlDirecta);
const esVistaPrevia = entorno === "preview";

// Abre una conexión, corre fn y la cierra
async function conBase(url, fn) {
  const c = new pg.Client({ connectionString: url.replace(/sslmode=(require|prefer|verify-ca)/, "sslmode=verify-full") });
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
}

const ubicacion = async (c) =>
  (await c.query("SELECT current_setting('neon.project_id', true) AS proyecto, current_setting('neon.branch_id', true) AS rama")).rows[0];

async function vaciarVistaPrevia() {
  const app = await conBase(urlApp, ubicacion);
  await conBase(urlDirecta, async (c) => {
    // La revisión y el borrado van por la misma conexión
    const motivo = motivoParaNoVaciar({ vercel: process.env.VERCEL, entorno, directa: await ubicacion(c), app });
    if (motivo) throw new Error(`no se vació la base: ${motivo}`);
    await c.query("SET lock_timeout = '30s'");
    await c.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public; DROP SCHEMA IF EXISTS drizzle CASCADE;");
  });
}

// Una conexión mal escrita o sin permisos detiene el build: producción sigue con la versión anterior
async function prepararRolApp() {
  const directa = await conBase(urlDirecta, async (c) => {
    if (await existeRol(c)) {
      await darPermisos(c);
      console.log(`✅ Permisos de ${ROL_APP} al día.`);
    } else {
      console.warn(`⚠️  No existe el rol ${ROL_APP}: la página usa el dueño de la base (README, «Usuario de la página»).`);
    }
    return ubicacion(c);
  });
  if (!urlLimitada) return;
  await conBase(urlLimitada, async (c) => {
    const app = await ubicacion(c);
    if (app.proyecto !== directa.proyecto || app.rama !== directa.rama) throw new Error("DATABASE_URL_APP no es de la misma rama que DATABASE_URL_UNPOOLED");
    const mal = await revisarPermisos(c);
    if (mal.length) throw new Error(`DATABASE_URL_APP: ${mal.join("; ")}`);
  });
  console.log("✅ La página se conecta con el rol limitado.");
}

function detener(texto, err) {
  console.error(`❌ ${texto}: ${err.message}`);
  process.exit(1);
}

if (!hayConexion) {
  if (entorno === "production") {
    console.error("❌ Falta DATABASE_URL_UNPOOLED en producción: no se pueden aplicar las migraciones.");
    process.exit(1);
  }
  if (esVistaPrevia && urlApp) {
    console.error("❌ La vista previa tiene DATABASE_URL pero no DATABASE_URL_UNPOOLED: no se puede vaciar su copia de los datos.");
    process.exit(1);
  }
  console.warn(`⚠️  Sin DATABASE_URL_UNPOOLED (${entorno}): se omiten las migraciones.`);
  process.exit(0);
}

if (esVistaPrevia) {
  console.log("▶ Vista previa: se vacía la copia de los datos…");
  await vaciarVistaPrevia().catch((err) => detener("Vista previa", err));
}

console.log(`▶ Migraciones (${entorno})…`);
const r = spawnSync("npx", ["drizzle-kit", "migrate"], { stdio: "inherit" });
if (r.status !== 0) {
  console.error("❌ La migración falló: se detiene el build.");
  process.exit(r.status ?? 1);
}
console.log("✅ Esquema al día.");

if (esVistaPrevia) {
  const cuentas = await conBase(urlDirecta, sembrarVistaPrevia).catch((err) => detener("Datos inventados", err));
  console.log(`✅ Datos inventados: ${cuentas.length} cuentas de ejemplo.`);
}

if (entorno === "production") await prepararRolApp().catch((err) => detener("Usuario de la página", err));
