// Calculadora de materiales (/calculadora): cuánto material hace falta para un pedido de calzado
// o marroquinería. Tabla FIJA de consumos aproximados por par o por pieza, con un margen de
// desperdicio; siempre da el mismo resultado y no depende de Gemini (Kan solo interpreta el texto
// libre, lib/asistente-ia.ts). Parte pura, probada en pruebas/unidad/calculadora.test.ts; las
// publicaciones del mercado las busca lib/calculadora.ts.
import { normalizarUnidad } from "./reglas-precio.ts";

// Unidades en que se cuenta cada material
export type UnidadMaterial = "pie2" | "par" | "m" | "g" | "unidad";
export const NOMBRE_UNIDAD: Record<UnidadMaterial, [string, string]> = {
  pie2: ["pie²", "pie²"],
  par: ["par", "pares"],
  m: ["metro", "metros"],
  g: ["gramo", "gramos"],
  unidad: ["pieza", "piezas"],
};

// Cada material: con qué categorías del mercado se busca (sobre el nombre de la categoría),
// en qué unidad se cuenta y cuánto se pierde al cortar o aplicar
type Material = { nombre: string; categoria: RegExp; unidad: UnidadMaterial; desperdicio: number };
export const MATERIALES = {
  cuero: { nombre: "Cuero para el corte", categoria: /cuero (bovino|caprino)|charol|gamuza/i, unidad: "pie2", desperdicio: 0.15 },
  forro: { nombre: "Forro", categoria: /forro/i, unidad: "pie2", desperdicio: 0.15 },
  suela: { nombre: "Suelas", categoria: /suela/i, unidad: "par", desperdicio: 0 },
  plantilla: { nombre: "Plantillas de armado", categoria: /plantilla/i, unidad: "par", desperdicio: 0 },
  hilo: { nombre: "Hilo", categoria: /hilo/i, unidad: "m", desperdicio: 0.1 },
  pegamento: { nombre: "Pegamento", categoria: /pegamento|cemento/i, unidad: "g", desperdicio: 0.1 },
  ojalillos: { nombre: "Ojalillos o remaches", categoria: /ojalillo|remache/i, unidad: "unidad", desperdicio: 0.05 },
  hebillas: { nombre: "Hebillas y herrajes", categoria: /herraje|hebilla/i, unidad: "unidad", desperdicio: 0.05 },
  cierres: { nombre: "Cierres o cremalleras", categoria: /cierre|cremallera/i, unidad: "unidad", desperdicio: 0 },
} satisfies Record<string, Material>;
export type ClaveMaterial = keyof typeof MATERIALES;

// Consumo aproximado por par (calzado) o por pieza (marroquinería), sin desperdicio
type Producto = { nombre: string; porPar: boolean; consumo: Partial<Record<ClaveMaterial, number>> };
export const PRODUCTOS = {
  botas: { nombre: "Botas", porPar: true, consumo: { cuero: 5, forro: 3, suela: 1, plantilla: 1, hilo: 8, pegamento: 60, ojalillos: 16 } },
  botines: { nombre: "Botines", porPar: true, consumo: { cuero: 3.5, forro: 2.5, suela: 1, plantilla: 1, hilo: 6, pegamento: 50, cierres: 2 } },
  zapatoFormal: { nombre: "Zapato formal", porPar: true, consumo: { cuero: 2.5, forro: 2, suela: 1, plantilla: 1, hilo: 5, pegamento: 40, ojalillos: 10 } },
  sandalia: { nombre: "Sandalias", porPar: true, consumo: { cuero: 1.5, suela: 1, plantilla: 1, hilo: 3, pegamento: 30, hebillas: 2 } },
  tenis: { nombre: "Tenis de cuero", porPar: true, consumo: { cuero: 2.5, forro: 2, suela: 1, plantilla: 1, hilo: 6, pegamento: 40, ojalillos: 14 } },
  cartera: { nombre: "Carteras", porPar: false, consumo: { cuero: 6, forro: 4, hilo: 15, pegamento: 30, hebillas: 4, cierres: 1 } },
  billetera: { nombre: "Billeteras", porPar: false, consumo: { cuero: 1, forro: 0.8, hilo: 4, pegamento: 10 } },
  cinturon: { nombre: "Cinturones", porPar: false, consumo: { cuero: 1.2, hilo: 3, hebillas: 1 } },
  mochila: { nombre: "Mochilas", porPar: false, consumo: { cuero: 9, forro: 6, hilo: 25, pegamento: 40, hebillas: 8, cierres: 2 } },
} satisfies Record<string, Producto>;
export type ClaveProducto = keyof typeof PRODUCTOS;
export const esProducto = (v: unknown): v is ClaveProducto => typeof v === "string" && Object.hasOwn(PRODUCTOS, v);

export const MAX_ITEMS = 10;
export const MAX_CANTIDAD_ITEM = 5000;

export type Item = { producto: ClaveProducto; cantidad: number };
// Ajustes del taller a la tabla: { "botas.cuero": 4.2 } cambia el consumo de cuero por par de botas
export type Ajustes = Record<string, number>;

// Lee los productos que manda la página: [{ producto, cantidad }]. Junta los repetidos.
export function leerItems(valor: unknown): { items: Item[] } | { error: string } {
  if (!Array.isArray(valor) || !valor.length) return { error: "Elegí al menos un producto y cuántos vas a hacer." };
  if (valor.length > MAX_ITEMS) return { error: `Podés calcular como máximo ${MAX_ITEMS} productos a la vez.` };
  const juntos = new Map<ClaveProducto, number>();
  for (const v of valor) {
    const producto = (v as { producto?: unknown })?.producto;
    const cantidad = Number((v as { cantidad?: unknown })?.cantidad);
    if (!esProducto(producto)) return { error: "Uno de los productos no está en la lista." };
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > MAX_CANTIDAD_ITEM)
      return { error: `La cantidad de ${PRODUCTOS[producto].nombre.toLowerCase()} tiene que ser un número entero de 1 a ${MAX_CANTIDAD_ITEM}.` };
    juntos.set(producto, (juntos.get(producto) ?? 0) + cantidad);
  }
  for (const [producto, cantidad] of juntos)
    if (cantidad > MAX_CANTIDAD_ITEM) return { error: `La cantidad de ${PRODUCTOS[producto].nombre.toLowerCase()} pasa de ${MAX_CANTIDAD_ITEM}.` };
  return { items: [...juntos].map(([producto, cantidad]) => ({ producto, cantidad })) };
}

export const MAX_CONSUMO = 1000;

// Solo se aceptan ajustes de productos y materiales de la tabla, entre 0 y MAX_CONSUMO por par o pieza
export function leerAjustes(valor: unknown): Ajustes {
  const ajustes: Ajustes = {};
  if (!valor || typeof valor !== "object") return ajustes;
  for (const [clave, v] of Object.entries(valor as Record<string, unknown>)) {
    const [p, m] = clave.split(".");
    const n = Number(v);
    if (esProducto(p) && Object.hasOwn(PRODUCTOS[p].consumo, m) && Number.isFinite(n) && n >= 0 && n <= MAX_CONSUMO)
      ajustes[clave] = Math.round(n * 100) / 100;
  }
  return ajustes;
}

// En calzado la página pide el material POR ZAPATO; la tabla, la cuenta y lo guardado van POR PAR.
// Suelas y plantillas se cuentan en pares: 1 suela por zapato = 1 par por par. Lo demás se duplica.
const duplica = (producto: ClaveProducto, material: ClaveMaterial) => PRODUCTOS[producto].porPar && MATERIALES[material].unidad !== "par";
const dosDecimales = (n: number) => Math.round(n * 100) / 100;
export const aPorPar = (producto: ClaveProducto, material: ClaveMaterial, valor: number) => dosDecimales(duplica(producto, material) ? valor * 2 : valor);
export const aComoSePide = (producto: ClaveProducto, material: ClaveMaterial, porPar: number) =>
  dosDecimales(duplica(producto, material) ? porPar / 2 : porPar);
// Unidad en que se pide: las suelas y plantillas de un zapato son piezas, no pares
export const unidadComoSePide = (producto: ClaveProducto, material: ClaveMaterial): UnidadMaterial =>
  PRODUCTOS[producto].porPar && MATERIALES[material].unidad === "par" ? "unidad" : MATERIALES[material].unidad;

export type ConsumoGuardado = { producto: ClaveProducto; material: ClaveMaterial; cantidad: number };

// Lo que se guarda en la cuenta: de los productos que vienen, solo lo distinto del ejemplo de la tabla
// (lo igual se borra, así un cambio en la tabla le llega a quien no la cambió)
export function consumosAGuardar(ajustes: Ajustes): { productos: ClaveProducto[]; filas: ConsumoGuardado[] } {
  const productos = new Set<ClaveProducto>();
  const filas: ConsumoGuardado[] = [];
  for (const [clave, cantidad] of Object.entries(ajustes)) {
    const [producto, material] = clave.split(".") as [ClaveProducto, ClaveMaterial];
    productos.add(producto);
    if ((PRODUCTOS[producto].consumo as Partial<Record<ClaveMaterial, number>>)[material] !== cantidad) filas.push({ producto, material, cantidad });
  }
  return { productos: [...productos], filas };
}

// Redondeo hacia arriba según la unidad: pie² de a medio, gramos de a 10, el resto enteros
export function redondear(cantidad: number, unidad: UnidadMaterial) {
  const n = Math.max(0, cantidad - 1e-9);
  if (unidad === "pie2") return Math.ceil(n * 2) / 2;
  if (unidad === "g") return Math.ceil(n / 10) * 10;
  return Math.ceil(n);
}

export type Necesidad = { material: ClaveMaterial; nombre: string; unidad: UnidadMaterial; cantidad: number };

// Cuánto de cada material hace falta para todos los productos, con el desperdicio, en el orden de MATERIALES
export function necesidades(items: Item[], ajustes: Ajustes = {}): Necesidad[] {
  const total = new Map<ClaveMaterial, number>();
  for (const { producto, cantidad } of items) {
    for (const [m, porUnidad] of Object.entries(PRODUCTOS[producto].consumo) as [ClaveMaterial, number][]) {
      const consumo = ajustes[`${producto}.${m}`] ?? porUnidad;
      total.set(m, (total.get(m) ?? 0) + consumo * cantidad);
    }
  }
  return (Object.keys(MATERIALES) as ClaveMaterial[])
    .filter((m) => (total.get(m) ?? 0) > 0)
    .map((m) => {
      const mat = MATERIALES[m];
      return { material: m, nombre: mat.nombre, unidad: mat.unidad, cantidad: redondear(total.get(m)! * (1 + mat.desperdicio), mat.unidad) };
    });
}

// Cuántas unidades de la publicación equivalen a una unidad del material (null si no se pueden comparar:
// por ejemplo hilo «por carrete» contra metros). Docenas, kilos, libras y m² se convierten.
export function factorDeUnidad(unidadMaterial: UnidadMaterial, unidadOferta: unknown): number | null {
  const u = normalizarUnidad(unidadOferta);
  const iguales: Record<UnidadMaterial, string> = { pie2: "pie2", par: "par", m: "m", g: "g", unidad: "unidad" };
  if (u === iguales[unidadMaterial]) return 1;
  if ((unidadMaterial === "par" || unidadMaterial === "unidad") && u === "docena") return 1 / 12;
  if (unidadMaterial === "pie2" && u === "m2") return 1 / 10.7639;
  if (unidadMaterial === "g" && u === "kg") return 1 / 1000;
  if (unidadMaterial === "g" && u === "lb") return 1 / 453.592;
  return null;
}

// Cantidad a pedir en la unidad de la publicación (hacia arriba, con 2 decimales como máximo)
export const cantidadEnOferta = (cantidad: number, factor: number) => Math.ceil(cantidad * factor * 100 - 1e-9) / 100;

export const textoCantidad = (cantidad: number, unidad: UnidadMaterial) =>
  `${cantidad.toLocaleString("es-NI", { maximumFractionDigits: 2 })} ${NOMBRE_UNIDAD[unidad][cantidad === 1 ? 0 : 1]}`;
