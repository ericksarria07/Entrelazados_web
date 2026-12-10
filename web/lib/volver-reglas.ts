// ?volver= de /login: a dónde ir después de entrar. Solo rutas del propio sitio, para no servir
// de redirección abierta (phishing: «entra de nuevo» en una página falsa).
// Ojo: el navegador borra tabs y saltos de línea de una URL, así que "/\t/otro.com" termina
// siendo "//otro.com". Por eso no basta con mirar los primeros caracteres: se arma la URL y se
// exige que el origen siga siendo el del sitio. Devuelve la ruta (con ?búsqueda y #ancla) o null.
export function rutaParaVolver(valor: string | null | undefined, origen: string): string | null {
  if (!valor || valor.length > 2000 || !valor.startsWith("/")) return null;
  // Caracteres de control (tab, saltos de línea…) y barra invertida: nunca en una ruta propia
  if (/[\u0000-\u001f\u007f\\]/.test(valor)) return null;
  let url: URL;
  try {
    url = new URL(valor, origen);
  } catch {
    return null;
  }
  if (url.origin !== new URL(origen).origin) return null;
  return url.pathname + url.search + url.hash;
}
