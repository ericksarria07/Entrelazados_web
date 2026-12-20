// Reglas puras del registro de errores del servidor (lib/errores.ts): qué se guarda y cómo se agrupa.
// Sin "@/" para que las pruebas unitarias lo importen directo.
import { createHash } from "node:crypto";

export const MAX_MENSAJE = 500;
export const MAX_PILA = 4000;
export const MAX_RUTA = 300;

// Tapa lo que no debe quedar guardado ni salir en un correo: conexiones, tokens y correos
export function ocultarDatos(texto: string): string {
  return texto
    .replace(/\b(postgres(?:ql)?|mysql|redis|https?):\/\/[^\s'"]*@[^\s'"]*/gi, "$1://[conexión]")
    .replace(/\bBearer\s+[\w.~+/=-]+/gi, "Bearer [token]")
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, "[token]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[correo]")
    .replace(/\b[a-f0-9]{32,}\b/gi, "[token]")
    .replace(/([?&](?:token|codigo|key|secret|password)=)[^&\s'"]+/gi, "$1[oculto]");
}

// Lo que cambia de una vez a otra (ids, números, fechas) no debe separar el mismo error
export function normalizarMensaje(mensaje: string): string {
  return ocultarDatos(mensaje)
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[uuid]")
    .replace(/\d+(?:[.,:-]\d+)*/g, "N")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// En la ruta, los segmentos numéricos son ids: /api/ofertas/12 y /api/ofertas/13 son la misma ruta
export function normalizarRuta(ruta: string): string {
  const sinConsulta = ruta.split("?")[0] || "/";
  return recortar(sinConsulta.replace(/\/\d+(?=\/|$)/g, "/:id"), MAX_RUTA);
}

export function firmaError(metodo: string, ruta: string, mensaje: string): string {
  return createHash("sha256").update(`${metodo.toUpperCase()} ${normalizarRuta(ruta)} ${normalizarMensaje(mensaje)}`).digest("hex");
}

export function recortar(texto: string, maximo: number): string {
  return texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1)}…`;
}

// Mensaje y pila de cualquier cosa que se haya lanzado
export function describirError(err: unknown): { mensaje: string; pila: string | null } {
  if (err instanceof Error) {
    const mensaje = err.message || err.name || "Error sin mensaje";
    return { mensaje, pila: err.stack ?? null };
  }
  if (typeof err === "string") return { mensaje: err || "Error sin mensaje", pila: null };
  try {
    return { mensaje: JSON.stringify(err) ?? String(err), pila: null };
  } catch {
    return { mensaje: String(err), pila: null };
  }
}

// Fila lista para guardar: todo oculto y recortado
export function prepararError(err: unknown, metodo: string, ruta: string) {
  const { mensaje, pila } = describirError(err);
  const m = recortar(ocultarDatos(mensaje), MAX_MENSAJE);
  return {
    firma: firmaError(metodo, ruta, mensaje),
    metodo: recortar(metodo.toUpperCase(), 10),
    ruta: normalizarRuta(ruta),
    mensaje: m,
    pila: pila ? recortar(ocultarDatos(pila), MAX_PILA) : null,
  };
}

// Primera línea del mensaje, para el correo (nunca la pila)
export const primeraLinea = (mensaje: string) => recortar(mensaje.split("\n")[0].trim(), 160);
