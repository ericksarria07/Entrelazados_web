"use client";
// Aviso de cookies: sale abajo en todas las páginas hasta que se pulsa «Entendido». El sitio solo
// usa una cookie necesaria (la de la sesión) y lo que guarda el navegador para que el sitio
// funcione; no hay cookies de publicidad ni de seguimiento, así que no hace falta pedir permiso,
// solo informar. Lo cuenta /privacidad#cookies. Si cambia lo que se guarda, sube VERSION.
import Link from "next/link";
import { useSyncExternalStore } from "react";

const CLAVE = "entrelazados-aviso-cookies";
const VERSION = "1";

const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => {
  oyentes.add(f);
  window.addEventListener("storage", f);
  return () => {
    oyentes.delete(f);
    window.removeEventListener("storage", f);
  };
};
const leido = () => {
  try {
    return localStorage.getItem(CLAVE) === VERSION;
  } catch {
    return true; // sin almacenamiento (modo privado estricto): no se insiste
  }
};

export default function AvisoCookies() {
  // En el servidor cuenta como leído: así no aparece y desaparece al cargar
  const visto = useSyncExternalStore(suscribir, leido, () => true);
  if (visto) return null;
  function entendido() {
    try {
      localStorage.setItem(CLAVE, VERSION);
    } catch {
      /* sin almacenamiento: se oculta igual */
    }
    oyentes.forEach((f) => f());
  }
  return (
    <section className="aviso-cookies" aria-label="Aviso de cookies" id="aviso-cookies">
      <p>
        Usamos una sola cookie, la que mantiene tu sesión abierta, y guardamos en tu navegador tus preferencias (como el modo oscuro). No usamos cookies de
        publicidad ni de seguimiento. <Link href="/privacidad#cookies">Más detalles</Link>
      </p>
      <button type="button" className="aviso-cookies-boton" id="btn-cookies-entendido" onClick={entendido}>
        Entendido
      </button>
    </section>
  );
}
