// Errores del servidor en el panel de /admin: listarlos y marcarlos como resueltos.
// Aparte de lib/errores.ts porque este usa ErrorHttp y lib/http.ts importa lib/errores.ts.
import { type Autor, registrar } from "@/lib/bitacora";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { type Paginacion, respuestaPaginada } from "@/lib/utilidades";

export type ErrorServidor = {
  id: number;
  metodo: string;
  ruta: string;
  mensaje: string;
  pila: string | null;
  veces: number;
  primeraVez: string;
  ultimaVez: string;
  avisado: boolean;
  resuelto: string | null;
};

// Para el panel: los abiertos (o los resueltos), el más reciente primero
export async function listarErrores(estado: string | null, p: Paginacion) {
  const resueltos = estado === "resueltos";
  const condicion = resueltos ? "resuelto_en IS NOT NULL" : "resuelto_en IS NULL";
  const pool = obtenerPool();
  const [{ rows }, { rows: conteo }] = await Promise.all([
    pool.query<ErrorServidor>(
      `SELECT error_id AS id, metodo, ruta, mensaje, pila, veces, primera_vez AS "primeraVez", ultima_vez AS "ultimaVez",
              avisado_en IS NOT NULL AS avisado, resuelto_en AS resuelto
       FROM errores_servidor WHERE ${condicion} ORDER BY ultima_vez DESC LIMIT $1 OFFSET $2`,
      [p.porPagina, p.offset]
    ),
    pool.query<{ total: number; abiertos: number }>(
      `SELECT count(*) FILTER (WHERE ${condicion})::int AS total, count(*) FILTER (WHERE resuelto_en IS NULL)::int AS abiertos FROM errores_servidor`
    ),
  ]);
  return { ...respuestaPaginada(rows, conteo[0].total, p), abiertos: conteo[0].abiertos };
}

export async function resolverError(idTexto: string, autor: Autor) {
  const id = Number(idTexto);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, "Error no válido.");
  await enTransaccion(async (c) => {
    const {
      rows: [e],
    } = await c.query<{ metodo: string; ruta: string }>(
      `UPDATE errores_servidor SET resuelto_en = now() WHERE error_id = $1 AND resuelto_en IS NULL RETURNING metodo, ruta`,
      [id]
    );
    if (!e) {
      const existe = await c.query(`SELECT 1 FROM errores_servidor WHERE error_id = $1`, [id]);
      throw existe.rowCount ? new ErrorHttp(409, "Ese error ya estaba resuelto.") : new ErrorHttp(404, "No encontramos ese error.");
    }
    await registrar(c, autor, { accion: "error_resolver", objetivo: "Error", objetivoId: id, detalle: { ruta: `${e.metodo} ${e.ruta}` } });
  });
}
