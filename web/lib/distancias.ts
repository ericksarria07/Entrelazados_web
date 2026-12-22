// ==========================================================================
// DISTANCIAS POR CARRETERA entre quien mira el mercado y cada proveedor
//
// Cada persona puede marcar su punto en el mapa (perfil). Si no lo marcó, se usa la
// cabecera de su departamento y la distancia se muestra como aproximada.
// Los km y el tiempo en carro los calcula openrouteservice (datos de OpenStreetMap):
// recibe solo coordenadas, nunca nombres ni identificadores. Lo calculado se guarda 90 días
// en rutas_calculadas. Sin llave, si el servicio falla o si no hay camino (Islas del Maíz),
// se usa la línea recta y así se dice.
//   RUTAS_API_KEY   llave de openrouteservice (opcional)
//   RUTAS_API_URL   otra dirección del mismo servicio (las pruebas usan una simulada)
// ==========================================================================
import { obtenerPool } from "@/lib/db";
import { ubicarDepartamento } from "@/lib/departamentos";
import { type Distancia, type Punto, aKm, clavePunto, metrosEnLineaRecta, redondearKm } from "@/lib/distancias-reglas";

const URL_RUTAS = "https://api.heigit.org/openrouteservice/v2/matrix/driving-car";
const DIAS_GUARDADA = 90;
const DESTINOS_POR_PEDIDO = 1000; // el servicio acepta 3500 pares
const ESPERA_MS = 4000;
const PAUSA_TRAS_FALLO_MS = 60_000;

type Ubicacion = Punto & { exacta: boolean; departamento: string | null };
type Ruta = { metros: number | null; segundos: number | null };

// Solo quien mira usa su punto tal cual; el de los demás se redondea a ~1 km, para que no se
// pueda ubicar un local midiendo distancias desde varios lugares
async function ubicacionesDe(ids: number[], exactoDe: number | null): Promise<Map<number, Ubicacion>> {
  const { rows } = await obtenerPool().query<{
    usuario_id: number;
    latitud: number | null;
    longitud: number | null;
    nombre_departamento: string | null;
  }>(
    `SELECT p.usuario_id, p.latitud, p.longitud, d.nombre_departamento
     FROM perfiles_usuarios p LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
     WHERE p.usuario_id = ANY($1::int[])`,
    [ids]
  );
  const mapa = new Map<number, Ubicacion>();
  for (const f of rows) {
    const depto = ubicarDepartamento(f.nombre_departamento);
    const departamento = depto?.nombre ?? null;
    const punto = f.usuario_id === exactoDe ? (v: number) => v : redondearKm;
    if (f.latitud !== null && f.longitud !== null) mapa.set(f.usuario_id, { lat: punto(f.latitud), lng: punto(f.longitud), exacta: true, departamento });
    else if (depto) mapa.set(f.usuario_id, { lat: depto.lat, lng: depto.lng, exacta: false, departamento });
  }
  return mapa;
}

// Si el servicio falla, esta instancia no lo vuelve a intentar durante un minuto
let enPausaHasta = 0;

async function pedirRutas(origen: Punto, destinos: Punto[]): Promise<Ruta[] | null> {
  const llave = (process.env.RUTAS_API_KEY ?? "").trim();
  if (!llave || Date.now() < enPausaHasta) return null;
  try {
    const res = await fetch((process.env.RUTAS_API_URL ?? "").trim() || URL_RUTAS, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: llave },
      // El servicio usa [longitud, latitud]
      body: JSON.stringify({
        locations: [origen, ...destinos].map((p) => [p.lng, p.lat]),
        sources: ["0"],
        destinations: destinos.map((_, i) => String(i + 1)),
        metrics: ["distance", "duration"],
      }),
      signal: AbortSignal.timeout(ESPERA_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const datos = (await res.json()) as { distances?: (number | null)[][]; durations?: (number | null)[][] };
    const metros = datos.distances?.[0];
    const segundos = datos.durations?.[0];
    if (metros?.length !== destinos.length || segundos?.length !== destinos.length) throw new Error("respuesta incompleta");
    const entero = (n: number | null) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : null);
    return destinos.map((_, i) => ({ metros: entero(metros[i]), segundos: entero(segundos[i]) }));
  } catch (err) {
    enPausaHasta = Date.now() + PAUSA_TRAS_FALLO_MS;
    console.error("⚠️ No se pudieron calcular rutas por carretera:", (err as Error).message);
    return null;
  }
}

// Rutas desde un punto, primero las guardadas y después las que falten en un solo pedido
async function rutasDesde(origen: Punto, destinos: Punto[]): Promise<Map<string, Ruta>> {
  const pendientes = new Map(destinos.map((p) => [clavePunto(p), p]));
  const rutas = new Map<string, Ruta>();
  const desde = clavePunto(origen);
  const pool = obtenerPool();
  const { rows } = await pool.query<Ruta & { destino: string }>(
    `SELECT destino, metros, segundos FROM rutas_calculadas
     WHERE origen = $1 AND destino = ANY($2::text[]) AND calculada_en > now() - $3 * interval '1 day'`,
    [desde, [...pendientes.keys()], DIAS_GUARDADA]
  );
  for (const f of rows) {
    rutas.set(f.destino, f);
    pendientes.delete(f.destino);
  }
  const faltan = [...pendientes.values()];
  for (let i = 0; i < faltan.length; i += DESTINOS_POR_PEDIDO) {
    const grupo = faltan.slice(i, i + DESTINOS_POR_PEDIDO);
    const nuevas = await pedirRutas(origen, grupo);
    if (!nuevas) break;
    grupo.forEach((p, j) => rutas.set(clavePunto(p), nuevas[j]));
    await pool.query(
      `INSERT INTO rutas_calculadas (origen, destino, metros, segundos)
       SELECT $1, d, m, s FROM unnest($2::text[], $3::int[], $4::int[]) AS x(d, m, s)
       ON CONFLICT (origen, destino) DO UPDATE SET metros = EXCLUDED.metros, segundos = EXCLUDED.segundos, calculada_en = now()`,
      [desde, grupo.map(clavePunto), nuevas.map((r) => r.metros), nuevas.map((r) => r.segundos)]
    );
  }
  return rutas;
}

// Distancia de `usuarioId` a cada proveedor. Quien no tiene una ubicación reconocible no aparece.
// redondearOrigen: cuando el resultado lo va a ver otra persona y no quien está en el origen.
export async function distanciasA(usuarioId: number, proveedorIds: number[], { redondearOrigen = false } = {}): Promise<Map<number, Distancia>> {
  const otros = [...new Set(proveedorIds)].filter((id) => id !== usuarioId);
  const resultado = new Map<number, Distancia>();
  if (!otros.length) return resultado;
  const ubicaciones = await ubicacionesDe([usuarioId, ...otros], redondearOrigen ? null : usuarioId);
  const yo = ubicaciones.get(usuarioId);
  if (!yo) return resultado;
  const destinos = otros.flatMap((id) => ubicaciones.get(id) ?? []);
  if (!destinos.length) return resultado;
  const rutas = await rutasDesde(yo, destinos);
  for (const id of otros) {
    const u = ubicaciones.get(id);
    if (!u) continue;
    const ruta = rutas.get(clavePunto(u));
    const porCarretera = ruta !== undefined && ruta.metros !== null;
    resultado.set(id, {
      km: aKm(porCarretera ? ruta.metros! : metrosEnLineaRecta(yo, u)),
      minutos: porCarretera && ruta.segundos !== null ? Math.round(ruta.segundos / 60) : null,
      porCarretera,
      aproximada: !yo.exacta || !u.exacta,
      mismoDepartamento: yo.departamento !== null && yo.departamento === u.departamento,
      miPuntoMarcado: yo.exacta,
    });
  }
  return resultado;
}

// Proveedores con publicaciones a `maxKm` o menos (los propios siempre entran)
export async function proveedoresCerca(usuarioId: number, maxKm: number): Promise<number[]> {
  const { rows } = await obtenerPool().query<{ id: number }>("SELECT DISTINCT proveedor_id AS id FROM ofertas");
  const distancias = await distanciasA(usuarioId, rows.map((f) => f.id));
  return [usuarioId, ...[...distancias].filter(([, d]) => d.km <= maxKm).map(([id]) => id)];
}

// Lo llama la corrida de cada hora
export async function limpiarRutasViejas(): Promise<number> {
  const { rowCount } = await obtenerPool().query("DELETE FROM rutas_calculadas WHERE calculada_en < now() - $1 * interval '1 day'", [DIAS_GUARDADA]);
  return rowCount ?? 0;
}
