// Primeros pasos de /inicio: lee de la base qué tiene hecho la cuenta (una sola consulta) y
// arma los pasos con lib/primeros-pasos-reglas.ts.
import { obtenerPool } from "@/lib/db";
import { type EstadoCuenta, type Paso, pasosDe } from "@/lib/primeros-pasos-reglas";

export async function primerosPasos(usuarioId: number, rol: string): Promise<Paso[] | null> {
  if (pasosDe(rol, { foto: false, ubicacion: false, verificacion: false, publicaciones: 0, pedidos: 0, alertas: 0 }) === null) return null;
  const { rows } = await obtenerPool().query<EstadoCuenta>(
    `SELECT coalesce(p.foto_perfil_url, '') <> '' AS foto,
            p.latitud IS NOT NULL AS ubicacion,
            EXISTS (SELECT 1 FROM verificaciones_antifraude v
                    WHERE v.usuario_id = $1 AND (v.enviada_en IS NOT NULL OR v.estado_final = 'Verificado')) AS verificacion,
            (SELECT count(*)::int FROM ofertas o WHERE o.proveedor_id = $1) AS publicaciones,
            (SELECT count(*)::int FROM pedidos_cotizacion pc WHERE pc.emprendedor_id = $1) AS pedidos,
            (SELECT count(*)::int FROM alertas_busqueda a WHERE a.usuario_id = $1) AS alertas
     FROM usuarios u
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id
     WHERE u.usuario_id = $1`,
    [usuarioId]
  );
  return rows[0] ? pasosDe(rol, rows[0]) : null;
}
