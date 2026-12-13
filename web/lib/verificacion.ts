// ==========================================================================
// VERIFICACIÓN CON DOCUMENTOS (insignia «Verificado» de los proveedores)
//
// El proveedor manda desde Mi perfil una foto de su cédula o RUC y una selfie sosteniéndola
// (POST /api/cuenta/verificacion). Quedan en el Blob privado (lib/archivos-privados.ts, carpeta
// "verificacion/") y en verificaciones_antifraude con estado 'Pendiente' y enviada_en: así
// sabe la administración que hay que revisarla. Los administradores reciben un aviso, ven las
// fotos en /admin (sección Verificaciones) y la aprueban o la rechazan con un motivo; el
// proveedor recibe el resultado en la campana y por correo.
//
// Es voluntaria: sin ella se publica, se vende y se subasta igual. El administrador puede seguir
// dando o quitando la insignia a mano (PUT /api/admin/usuarios/[id]/verificacion).
//
// Privacidad: las fotos se borran DIAS_CONSERVAR_DOCUMENTOS días después de la revisión (el cron
// de cada hora), al mandar otras y al eliminar la cuenta. «Descargar mis datos» trae el estado,
// no las fotos.
// ==========================================================================
import type { PoolClient } from "pg";
import { borrarPrivados, guardarPrivado, leerPrivado } from "@/lib/archivos-privados";
import { type Autor, registrar } from "@/lib/bitacora";
import { enTransaccion, obtenerPool } from "@/lib/db";
import type { Foto } from "@/lib/fotos";
import { ErrorHttp } from "@/lib/http";
import { limite } from "@/lib/limites";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { type Paginacion, respuestaPaginada } from "@/lib/utilidades";
import {
  DIAS_CONSERVAR_DOCUMENTOS,
  type EstadoVerificacion,
  type TipoDocumento,
  estadoVerificacion,
  leerMotivoRechazo,
  puedeEnviar,
} from "@/lib/verificacion-reglas";

export type MiVerificacion = {
  estado: EstadoVerificacion;
  motivo: string | null;
  enviada: string | null;
  revisada: string | null;
};

type Fila = {
  estado: string | null;
  enviadaEn: Date | null;
  revisadaEn: Date | null;
  motivo: string | null;
  identidad: string | null;
  selfie: string | null;
};

const COLUMNAS = `estado_final AS estado, enviada_en AS "enviadaEn", revisada_en AS "revisadaEn", motivo_rechazo AS motivo,
                  foto_identidad_url AS identidad, foto_selfie_url AS selfie`;

const aMia = (f: Fila | undefined): MiVerificacion => ({
  estado: estadoVerificacion(f),
  motivo: f && f.estado === "Rechazado" ? f.motivo : null,
  enviada: f?.enviadaEn ? f.enviadaEn.toISOString() : null,
  revisada: f?.revisadaEn ? f.revisadaEn.toISOString() : null,
});

export async function miVerificacion(usuarioId: number): Promise<MiVerificacion> {
  const { rows } = await obtenerPool().query<Fila>(`SELECT ${COLUMNAS} FROM verificaciones_antifraude WHERE usuario_id = $1`, [usuarioId]);
  return aMia(rows[0]);
}

// fotos = [identidad, selfie], ya revisadas (tipo y contenido) por la ruta
export async function enviarDocumentos(usuarioId: number, fotos: [Foto, Foto], urlBase: string | null): Promise<MiVerificacion> {
  const antes = await miVerificacion(usuarioId);
  if (!puedeEnviar(antes.estado)) {
    throw new ErrorHttp(409, antes.estado === "verificado" ? "Tu cuenta ya está verificada." : "Ya tenemos tus documentos y los estamos revisando.");
  }
  await limite("verificacion", `u${usuarioId}`).consumir();

  const guardadas: string[] = [];
  try {
    for (const f of fotos) guardadas.push(await guardarPrivado("verificacion", f));
  } catch (err) {
    await borrarPrivados("verificacion", guardadas);
    throw err;
  }

  let viejas: (string | null)[] = [];
  try {
    viejas = await enTransaccion(async (c) => {
      await c.query("INSERT INTO verificaciones_antifraude (usuario_id) VALUES ($1) ON CONFLICT (usuario_id) DO NOTHING", [usuarioId]);
      const {
        rows: [f],
      } = await c.query<Fila>(`SELECT ${COLUMNAS} FROM verificaciones_antifraude WHERE usuario_id = $1 FOR UPDATE`, [usuarioId]);
      // Otra pestaña pudo mandarlos mientras se subían las fotos
      if (!puedeEnviar(estadoVerificacion(f))) throw new ErrorHttp(409, "Ya tenemos tus documentos y los estamos revisando.");
      await c.query(
        `UPDATE verificaciones_antifraude
         SET foto_identidad_url = $2, foto_selfie_url = $3, cedula_ruc_subido = true, estado_final = 'Pendiente',
             enviada_en = now(), revisada_en = NULL, revisada_por = NULL, motivo_rechazo = NULL, fecha_actualizacion = now()
         WHERE usuario_id = $1`,
        [usuarioId, guardadas[0], guardadas[1]]
      );
      return [f.identidad, f.selfie];
    });
  } catch (err) {
    await borrarPrivados("verificacion", guardadas);
    throw err;
  }
  await borrarPrivados("verificacion", viejas);

  const { rows: admins } = await obtenerPool().query<{ usuario_id: number }>(
    `SELECT usuario_id FROM usuarios
     WHERE lower(tipo_rol) IN ('administrador', 'admin') AND estado_cuenta = 'Activo' AND eliminada_en IS NULL`
  );
  const mensaje = "Un proveedor mandó sus documentos para la insignia «Verificado». Revísalos en el panel de administración.";
  await enviarNotificaciones(
    admins.map((a) => ({
      usuarioId: a.usuario_id,
      tipo: "VerificacionSolicitada",
      mensaje,
      enlace: "/admin#verificaciones",
      referenciaId: usuarioId,
      agrupar: true,
      correo: { parrafos: [mensaje], textoBoton: "Ver las verificaciones" },
    })),
    urlBase
  );
  return miVerificacion(usuarioId);
}

// ---------------------------------------------------------- ADMINISTRACIÓN

export type VerificacionAdmin = {
  usuarioId: number;
  nombre: string;
  correo: string;
  ruc: string | null;
  nombreComercial: string | null;
  departamento: string | null;
  estado: EstadoVerificacion;
  enviada: string | null;
  revisada: string | null;
  revisor: string | null;
  motivo: string | null;
  tieneFotos: boolean;
};

// pendientes: las que esperan revisión, la más vieja primero. revisadas: aprobadas o rechazadas
// desde la sección (con revisada_en), la última primero.
export async function listarVerificaciones(estado: string | null, p: Paginacion) {
  const revisadas = estado === "revisadas";
  const condicion = revisadas
    ? "v.revisada_en IS NOT NULL AND v.estado_final IN ('Verificado', 'Rechazado')"
    : "v.estado_final = 'Pendiente' AND v.enviada_en IS NOT NULL";
  const pool = obtenerPool();
  const desde = `FROM verificaciones_antifraude v JOIN usuarios u ON u.usuario_id = v.usuario_id AND u.eliminada_en IS NULL`;
  const [{ rows }, { rows: conteo }] = await Promise.all([
    pool.query(
      `SELECT v.usuario_id AS "usuarioId", COALESCE(p.nombre_razon_social, '') AS nombre, u.correo_electronico AS correo,
              pr.numero_ruc AS ruc, pr.nombre_comercial AS "nombreComercial", d.nombre_departamento AS departamento,
              v.estado_final AS "estadoFinal", v.enviada_en AS "enviadaEn", v.revisada_en AS revisada,
              rp.nombre_razon_social AS revisor, v.motivo_rechazo AS motivo,
              (v.foto_identidad_url IS NOT NULL OR v.foto_selfie_url IS NOT NULL) AS "tieneFotos"
       ${desde}
       LEFT JOIN perfiles_usuarios p ON p.usuario_id = v.usuario_id
       LEFT JOIN proveedores pr ON pr.usuario_id = v.usuario_id
       LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
       LEFT JOIN perfiles_usuarios rp ON rp.usuario_id = v.revisada_por
       WHERE ${condicion}
       ORDER BY ${revisadas ? "v.revisada_en DESC" : "v.enviada_en ASC"}
       LIMIT $1 OFFSET $2`,
      [p.porPagina, p.offset]
    ),
    pool.query<{ total: number; pendientes: number }>(
      `SELECT count(*) FILTER (WHERE ${condicion})::int AS total,
              count(*) FILTER (WHERE v.estado_final = 'Pendiente' AND v.enviada_en IS NOT NULL)::int AS pendientes
       ${desde}`
    ),
  ]);
  const datos: VerificacionAdmin[] = rows.map(({ estadoFinal, enviadaEn, ...r }) => ({
    ...r,
    estado: estadoVerificacion({ estado: estadoFinal, enviadaEn }),
    enviada: enviadaEn,
  }));
  return { ...respuestaPaginada(datos, conteo[0].total, p), pendientes: conteo[0].pendientes };
}

export async function revisarVerificacion(
  autor: Autor,
  usuarioId: number,
  cuerpo: { aprobar?: unknown; motivo?: unknown },
  urlBase: string | null
): Promise<"verificado" | "rechazado"> {
  if (typeof cuerpo.aprobar !== "boolean") throw new ErrorHttp(400, "Indica si apruebas o rechazas la verificación.");
  let motivo: string | null = null;
  if (!cuerpo.aprobar) {
    const leido = leerMotivoRechazo(cuerpo.motivo);
    if ("error" in leido) throw new ErrorHttp(400, leido.error, { campo: "motivo" });
    motivo = leido.motivo;
  }
  if (usuarioId === autor.adminId) throw new ErrorHttp(400, "No puedes revisar tu propia verificación.");
  const estado = cuerpo.aprobar ? "Verificado" : "Rechazado";
  await enTransaccion(async (c) => {
    const { rowCount } = await c.query(
      `UPDATE verificaciones_antifraude
       SET estado_final = $2, motivo_rechazo = $3, revisada_en = now(), revisada_por = $4, fecha_actualizacion = now()
       WHERE usuario_id = $1 AND estado_final = 'Pendiente' AND enviada_en IS NOT NULL
         AND EXISTS (SELECT 1 FROM usuarios u WHERE u.usuario_id = $1 AND u.eliminada_en IS NULL)`,
      [usuarioId, estado, motivo, autor.adminId]
    );
    if (!rowCount) throw new ErrorHttp(409, "Esa verificación ya no está esperando revisión.");
    await registrar(c, autor, { accion: "verificacion_revisar", objetivo: "Usuario", objetivoId: usuarioId, usuarioId, detalle: { resultado: estado, motivo } });
  });

  const mensaje = cuerpo.aprobar
    ? "Revisamos tus documentos: tu cuenta ya tiene la insignia «Verificado» y se ve en tus publicaciones."
    : `No pudimos verificar tu cuenta. Motivo: ${motivo} Puedes mandar tus documentos otra vez desde Mi perfil.`;
  await enviarNotificaciones(
    [
      {
        usuarioId,
        tipo: "VerificacionRevisada",
        titulo: cuerpo.aprobar ? "Tu cuenta está verificada" : "No pudimos verificar tu cuenta",
        mensaje,
        enlace: "/perfil#verificacion",
        correo: { parrafos: [mensaje], textoBoton: "Ir a Mi perfil" },
      },
    ],
    urlBase
  );
  return cuerpo.aprobar ? "verificado" : "rechazado";
}

// La foto de un documento, para la administración; null si no existe o ya se borró
export async function leerDocumento(usuarioId: number, tipo: TipoDocumento) {
  const columna = tipo === "identidad" ? "foto_identidad_url" : "foto_selfie_url";
  const {
    rows: [f],
  } = await obtenerPool().query<{ ruta: string | null }>(`SELECT ${columna} AS ruta FROM verificaciones_antifraude WHERE usuario_id = $1`, [usuarioId]);
  return f?.ruta ? leerPrivado("verificacion", f.ruta) : null;
}

// ---------------------------------------------------------- LIMPIEZA

// Cron de cada hora: borra las fotos de las verificaciones revisadas hace más de DIAS_CONSERVAR_DOCUMENTOS días
export async function limpiarDocumentosViejos(): Promise<number> {
  const { rows } = await obtenerPool().query<{ identidad: string | null; selfie: string | null }>(
    `UPDATE verificaciones_antifraude v SET foto_identidad_url = NULL, foto_selfie_url = NULL
     FROM (SELECT usuario_id, foto_identidad_url AS identidad, foto_selfie_url AS selfie FROM verificaciones_antifraude
           WHERE revisada_en < now() - make_interval(days => $1)
             AND (foto_identidad_url IS NOT NULL OR foto_selfie_url IS NOT NULL)
           LIMIT 200 FOR UPDATE) viejas
     WHERE v.usuario_id = viejas.usuario_id
     RETURNING viejas.identidad, viejas.selfie`,
    [DIAS_CONSERVAR_DOCUMENTOS]
  );
  await borrarPrivados("verificacion", rows.flatMap((r) => [r.identidad, r.selfie]));
  return rows.length;
}

// Las fotos de una cuenta, para borrarlas después de eliminarla (se leen dentro de la transacción)
export async function documentosDe(c: Pick<PoolClient, "query">, usuarioId: number): Promise<(string | null)[]> {
  const { rows } = await c.query<{ identidad: string | null; selfie: string | null }>(
    "SELECT foto_identidad_url AS identidad, foto_selfie_url AS selfie FROM verificaciones_antifraude WHERE usuario_id = $1",
    [usuarioId]
  );
  return rows.flatMap((r) => [r.identidad, r.selfie]);
}

export const borrarDocumentos = (rutas: (string | null)[]) => borrarPrivados("verificacion", rutas);
