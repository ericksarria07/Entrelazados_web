// Recordatorio de reposición (lo llama la corrida de cada hora, app/api/cron/cerrar-subastas):
// avisa al emprendedor cuando su inventario de un material bajó del mínimo que fijó (Minimo) o cuando
// ya pasó el tiempo con que suele comprarlo y no tiene un pedido abierto de eso (Costumbre).
// Campana siempre; correo si no lo apagó en Mi perfil. Un aviso por material y nunca repetido antes
// de max(intervalo, 7 días): recordatorios_reposicion. Reglas puras en lib/reposicion-reglas.ts.
import { obtenerPool } from "@/lib/db";
import { type ClaveMaterial, MATERIALES, NOMBRE_UNIDAD } from "@/lib/calculadora-reglas";
import { esMaterial, materialDeCategoria } from "@/lib/inventario-reglas";
import { enviarNotificaciones, type AvisoNotificacion } from "@/lib/notificaciones";
import {
  INTERVALO_MINIMO_DIAS,
  intervaloDeCompra,
  MESES_DE_HISTORIA,
  puedeAvisarOtraVez,
  textoCostumbre,
  textoMinimo,
  tocaReponer,
} from "@/lib/reposicion-reglas";

const EMPRENDEDOR_ACTIVO = "lower(u.tipo_rol) = 'emprendedor' AND u.estado_cuenta = 'Activo' AND u.eliminada_en IS NULL";

type Compra = {
  emprendedor_id: number;
  tipo_origen: string;
  origen_id: number | null;
  estado_trato: string;
  fecha_cierre: string;
  cantidad: string | null;
  categoria: string | null;
  categoria_id: number | null;
  oferta_disponible: boolean;
};
type Candidato = { usuarioId: number; material: ClaveMaterial; motivo: "Minimo" | "Costumbre"; titulo: string; mensaje: string; intervalo: number | null };

// A dónde lleva el aviso: «Volver a pedir» la última publicación si sigue disponible; si no, el
// Mercado filtrado por la categoría de esa compra
function enlaceDe(ultima: Compra | undefined) {
  if (!ultima) return { enlace: "/mercado", boton: "Ver el Mercado" };
  if (ultima.tipo_origen === "Oferta" && ultima.oferta_disponible && ultima.origen_id)
    return {
      enlace: `/mercado?oferta=${ultima.origen_id}&comprar=1${ultima.cantidad ? `&cantidad=${Number(ultima.cantidad)}` : ""}`,
      boton: "Volver a pedir",
    };
  return { enlace: ultima.categoria_id ? `/mercado?categoria=${ultima.categoria_id}` : "/mercado", boton: "Ver el Mercado" };
}

export async function avisarReposicion(urlBase: string | null): Promise<number> {
  const pool = obtenerPool();
  const ahora = Date.now();

  // Compras de los últimos meses (las abiertas cuentan para no avisar de algo que ya está pidiendo)
  const { rows: compras } = await pool.query<Compra>(
    `SELECT t.emprendedor_id, t.tipo_origen, t.origen_id, t.estado_trato, t.fecha_cierre, t.cantidad,
            COALESCE(co.nombre_categoria, cp.nombre_categoria) AS categoria,
            COALESCE(o.categoria_id, p.categoria_id) AS categoria_id,
            (o.oferta_id IS NOT NULL AND NOT o.agotada AND (o.cantidad_disponible IS NULL OR o.cantidad_disponible > 0)) AS oferta_disponible
     FROM tratos_cerrados t
     JOIN usuarios u ON u.usuario_id = t.emprendedor_id
     LEFT JOIN ofertas o ON t.tipo_origen = 'Oferta' AND o.oferta_id = t.origen_id
     LEFT JOIN categorias_materiales co ON co.categoria_id = o.categoria_id
     LEFT JOIN pedidos_cotizacion p ON t.tipo_origen = 'Cotizacion' AND p.pedido_id = t.origen_id
     LEFT JOIN categorias_materiales cp ON cp.categoria_id = p.categoria_id
     WHERE t.estado_trato IN ('Completado', 'Pendiente', 'EnProceso')
       AND t.fecha_cierre > now() - make_interval(months => $1) AND ${EMPRENDEDOR_ACTIVO}
     ORDER BY t.fecha_cierre`,
    [MESES_DE_HISTORIA]
  );
  // Por taller y material: fechas de las completadas, si hay una abierta y la última completada
  const porClave = new Map<string, { fechas: string[]; abierta: boolean; ultima?: Compra }>();
  for (const c of compras) {
    const material = materialDeCategoria(c.categoria);
    if (!material) continue;
    const clave = `${c.emprendedor_id}.${material}`;
    const g = porClave.get(clave) ?? { fechas: [], abierta: false };
    if (c.estado_trato === "Completado") {
      g.fechas.push(c.fecha_cierre);
      g.ultima = c;
    } else g.abierta = true;
    porClave.set(clave, g);
  }

  const candidatos: Candidato[] = [];
  // 1. Inventario bajo el mínimo
  const { rows: bajos } = await pool.query<{ usuario_id: number; material: string; cantidad: string; minimo: string }>(
    `SELECT i.usuario_id, i.material, i.cantidad, i.minimo FROM inventario_taller i JOIN usuarios u ON u.usuario_id = i.usuario_id
     WHERE i.minimo IS NOT NULL AND i.cantidad < i.minimo AND ${EMPRENDEDOR_ACTIVO}`
  );
  for (const b of bajos) {
    if (!esMaterial(b.material) || porClave.get(`${b.usuario_id}.${b.material}`)?.abierta) continue;
    const m = MATERIALES[b.material];
    candidatos.push({
      usuarioId: b.usuario_id,
      material: b.material,
      motivo: "Minimo",
      intervalo: null,
      ...textoMinimo(m.nombre, NOMBRE_UNIDAD[m.unidad][1], Number(b.cantidad), Number(b.minimo)),
    });
  }
  // 2. Costumbre de compra (si no salió ya por el mínimo)
  for (const [clave, g] of porClave) {
    const [usuario, material] = clave.split(".") as [string, ClaveMaterial];
    const usuarioId = Number(usuario);
    if (g.abierta || !g.ultima || candidatos.some((c) => c.usuarioId === usuarioId && c.material === material)) continue;
    const intervalo = intervaloDeCompra(g.fechas);
    if (intervalo === null || !tocaReponer({ ultima: g.ultima.fecha_cierre, intervalo, ahora })) continue;
    candidatos.push({ usuarioId, material, motivo: "Costumbre", intervalo, ...textoCostumbre(MATERIALES[material].nombre, intervalo) });
  }
  if (!candidatos.length) return 0;

  const ids = [...new Set(candidatos.map((c) => c.usuarioId))];
  const { rows: previos } = await pool.query<{ usuario_id: number; material: string; avisado_en: string }>(
    "SELECT usuario_id, material, avisado_en FROM recordatorios_reposicion WHERE usuario_id = ANY($1)",
    [ids]
  );
  const avisadoEn = new Map(previos.map((p) => [`${p.usuario_id}.${p.material}`, p.avisado_en]));
  const { rows: prefs } = await pool.query<{ usuario_id: number; avisos_reposicion_correo: boolean }>(
    "SELECT usuario_id, avisos_reposicion_correo FROM usuarios WHERE usuario_id = ANY($1)",
    [ids]
  );
  const conCorreo = new Set(prefs.filter((p) => p.avisos_reposicion_correo).map((p) => p.usuario_id));

  const avisos: AvisoNotificacion[] = [];
  for (const c of candidatos) {
    const clave = `${c.usuarioId}.${c.material}`;
    if (!puedeAvisarOtraVez(avisadoEn.get(clave) ?? null, c.intervalo, ahora)) continue;
    // Se marca primero y solo si nadie lo marcó a la vez (dos corridas juntas no avisan dos veces)
    const espera = Math.max(INTERVALO_MINIMO_DIAS, c.intervalo ?? 0);
    const { rowCount } = await pool.query(
      `INSERT INTO recordatorios_reposicion (usuario_id, material, motivo) VALUES ($1, $2, $3)
       ON CONFLICT (usuario_id, material) DO UPDATE SET motivo = EXCLUDED.motivo, avisado_en = now()
       WHERE recordatorios_reposicion.avisado_en <= now() - make_interval(days => $4)`,
      [c.usuarioId, c.material, c.motivo, espera]
    );
    if (!rowCount) continue;
    const { enlace, boton } = enlaceDe(porClave.get(clave)?.ultima);
    avisos.push({
      usuarioId: c.usuarioId,
      tipo: "Reposicion",
      titulo: c.titulo,
      mensaje: c.mensaje,
      enlace,
      ...(conCorreo.has(c.usuarioId) ? { correo: { asunto: c.titulo, titulo: c.titulo, parrafos: [c.mensaje], textoBoton: boton } } : {}),
    });
  }
  await enviarNotificaciones(avisos, urlBase);
  return avisos.length;
}

export async function cambiarAvisosReposicion(usuarioId: number, encendido: boolean) {
  await obtenerPool().query("UPDATE usuarios SET avisos_reposicion_correo = $1 WHERE usuario_id = $2", [encendido, usuarioId]);
}
