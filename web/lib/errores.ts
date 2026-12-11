// ==========================================================================
// ERRORES DEL SERVIDOR: se guardan en errores_servidor (el log de Vercel dura poco en Hobby)
//
// - registrarError: lo llaman ruta()/conRespaldo() (lib/http.ts) y onRequestError
//   (instrumentation.ts, páginas y Server Components). Nunca lanza.
// - avisarErroresNuevos: la corrida de cada hora manda un correo a los administradores
//   con los errores que todavía no avisó (sin la pila ni datos personales).
// - El panel de /admin los lista y los marca como resueltos (app/api/admin/errores).
// ==========================================================================
import { correoConfigurado, enviarAviso } from "@/lib/correo";
import { obtenerPool } from "@/lib/db";
import { prepararError, primeraLinea } from "@/lib/errores-reglas";

const ESPERA_MAXIMA_MS = 3000;

export async function registrarError(err: unknown, { metodo, ruta }: { metodo: string; ruta: string }): Promise<void> {
  try {
    const e = prepararError(err, metodo, ruta);
    const guardar = obtenerPool().query(
      `INSERT INTO errores_servidor (firma, metodo, ruta, mensaje, pila)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (firma) DO UPDATE SET
         veces = errores_servidor.veces + 1,
         ultima_vez = now(),
         mensaje = EXCLUDED.mensaje,
         pila = COALESCE(EXCLUDED.pila, errores_servidor.pila),
         -- Si estaba resuelto y vuelve a pasar, se reabre y se avisa otra vez
         avisado_en = CASE WHEN errores_servidor.resuelto_en IS NULL THEN errores_servidor.avisado_en END,
         resuelto_en = NULL`,
      [e.firma, e.metodo, e.ruta, e.mensaje, e.pila]
    );
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const tope = new Promise<never>((_, rechazar) => {
      reloj = setTimeout(() => rechazar(new Error("tiempo agotado")), ESPERA_MAXIMA_MS);
    });
    try {
      await Promise.race([guardar, tope]);
    } finally {
      clearTimeout(reloj);
    }
  } catch (fallo) {
    // Si la base tampoco responde, queda solo el console.error de quien llamó
    console.error("⚠️ No se pudo guardar el error del servidor:", (fallo as Error).message);
  }
}

type Fila = { error_id: number; metodo: string; ruta: string; mensaje: string; veces: number };

// Un solo correo con lo nuevo desde la última corrida. Devuelve cuántos errores avisó.
export async function avisarErroresNuevos(base: string): Promise<number> {
  const pool = obtenerPool();
  const { rows } = await pool.query<Fila>(
    `SELECT error_id, metodo, ruta, mensaje, veces FROM errores_servidor
     WHERE avisado_en IS NULL AND resuelto_en IS NULL ORDER BY veces DESC, ultima_vez DESC`
  );
  if (!rows.length) return 0;

  const lineas = rows.slice(0, 15).map((e) => `${e.metodo} ${e.ruta} (${e.veces === 1 ? "1 vez" : `${e.veces} veces`}): ${primeraLinea(e.mensaje)}`);
  if (rows.length > 15) lineas.push(`…y ${rows.length - 15} más.`);
  const aviso = {
    asunto: rows.length === 1 ? "Un error nuevo en el sitio" : `${rows.length} errores nuevos en el sitio`,
    titulo: "Errores del servidor",
    parrafos: [
      rows.length === 1 ? "El servidor tuvo un error que no esperaba:" : `El servidor tuvo ${rows.length} errores que no esperaba:`,
      ...lineas,
      "En el panel de administración ves los detalles y los puedes marcar como resueltos.",
    ],
    boton: { texto: "Ver los errores", enlace: `${base}/admin#errores` },
  };

  if (!correoConfigurado()) {
    console.log(`📧 [sin correo] Aviso de errores a los administradores:\n  ${lineas.join("\n  ")}`);
  } else {
    const { rows: admins } = await pool.query<{ correo_electronico: string }>(
      `SELECT correo_electronico FROM usuarios
       WHERE lower(tipo_rol) IN ('administrador', 'admin') AND lower(COALESCE(estado_cuenta, '')) <> 'suspendido'`
    );
    const resultados = await Promise.allSettled(admins.map((a) => enviarAviso(a.correo_electronico, aviso)));
    const fallidos = resultados.filter((r) => r.status === "rejected");
    // Si no salió ninguno, se intenta en la próxima corrida
    if (admins.length && fallidos.length === admins.length) {
      console.error("⚠️ No se pudo mandar el aviso de errores:", (fallidos[0] as PromiseRejectedResult).reason?.message);
      return 0;
    }
  }
  await pool.query(`UPDATE errores_servidor SET avisado_en = now() WHERE error_id = ANY($1::int[])`, [rows.map((e) => e.error_id)]);
  return rows.length;
}

// Los resueltos hace más de 90 días ya no hacen falta
export async function limpiarErroresViejos(): Promise<number> {
  const { rowCount } = await obtenerPool().query(`DELETE FROM errores_servidor WHERE resuelto_en < now() - interval '90 days'`);
  return rowCount ?? 0;
}

export const contarErroresAbiertos = async () =>
  Number((await obtenerPool().query<{ n: string }>(`SELECT count(*) AS n FROM errores_servidor WHERE resuelto_en IS NULL`)).rows[0].n);
