// ==========================================================================
// REGLAS DE LAS DISTANCIAS: puntos, línea recta, redondeo y textos.
// Sin base de datos ni Next.js: las usan el servidor (lib/distancias.ts), las páginas
// y las pruebas unitarias.
// ==========================================================================
export type Punto = { lat: number; lng: number };

// Lo que ve quien mira una publicación. Nunca lleva las coordenadas de la otra persona.
export type Distancia = {
  km: number;
  // En carro; null si no se pudo calcular por carretera
  minutos: number | null;
  porCarretera: boolean;
  // true si a alguno de los dos le falta marcar su punto: se usó la cabecera de su departamento
  aproximada: boolean;
  mismoDepartamento: boolean;
  // false si a quien mira le falta marcar su punto (para invitarlo a hacerlo)
  miPuntoMarcado: boolean;
};

// Control de cercanía: en el máximo no se filtra (Nicaragua se cruza en unos 600 km)
export const RADIO = { minimo: 5, maximo: 500, paso: 5 };
export const textoRadio = (km: number) => (km >= RADIO.maximo ? "Todo el país" : `${km} km`);

// Rectángulo que contiene a Nicaragua, con las Islas del Maíz
const LIMITES = { sur: 10.6, norte: 15.1, oeste: -87.8, este: -82.5 };

// { lat, lng } dentro de Nicaragua con 4 decimales (≈ 11 m), o null
export function leerPunto(valor: unknown): Punto | null {
  if (typeof valor !== "object" || valor === null) return null;
  const { lat, lng } = valor as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < LIMITES.sur || lat > LIMITES.norte || lng < LIMITES.oeste || lng > LIMITES.este) return null;
  return { lat: Number(lat.toFixed(4)), lng: Number(lng.toFixed(4)) };
}

// 2 decimales ≈ 1,1 km: lo que se usa del punto de otra persona
export const redondearKm = (grados: number) => Number(grados.toFixed(2));

export const clavePunto = (p: Punto) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

// Metros en línea recta (haversine)
export function metrosEnLineaRecta(a: Punto, b: Punto): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Kilómetros enteros: con decimales se podría deducir el punto exacto de la otra persona
export const aKm = (metros: number) => Math.round(metros / 1000);

export function textoDuracion(minutos: number): string {
  if (minutos < 60) return `${Math.max(1, minutos)} min`;
  const resto = minutos % 60;
  return `${Math.floor(minutos / 60)} h${resto ? ` ${resto} min` : ""}`;
}

// "A 95 km por carretera (1 h 32 min en carro)", "En tu departamento", "A unos 75 km en línea recta"
export function textoDistancia(d: Distancia): string {
  if (d.aproximada && d.mismoDepartamento) return "En tu departamento";
  const km = d.km < 1 ? "A menos de 1 km" : `A ${d.aproximada || !d.porCarretera ? "unos " : ""}${d.km} km`;
  if (!d.porCarretera) return `${km} en línea recta`;
  return `${km} por carretera${d.minutos === null ? "" : ` (${textoDuracion(d.minutos)} en carro)`}`;
}
