"use client";
// Tarjeta de primeros pasos en /inicio: «Dejá tu cuenta lista · 2 de 4», una barra de avance
// cosida y cada paso con su ✓ o con su enlace. «Ocultar» la esconde en este navegador.
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { avance, type Paso } from "@/lib/primeros-pasos-reglas";
import estilos from "./primeros-pasos.module.css";

const clave = (id: number) => `entrelazados-primeros-pasos-oculto-${id}`;
// El localStorage se lee con useSyncExternalStore: en el servidor y en la primera pintura vale
// «no oculto», y si el navegador no deja leerlo (modo privado) la tarjeta se muestra igual
const avisos = new Set<() => void>();
function leerOculto(id: number) {
  try {
    return localStorage.getItem(clave(id)) === "1";
  } catch {
    return false;
  }
}

export default function TarjetaPrimerosPasos({ usuarioId, pasos }: { usuarioId: number; pasos: Paso[] }) {
  const oculto = useSyncExternalStore(
    (aviso) => {
      avisos.add(aviso);
      return () => avisos.delete(aviso);
    },
    () => leerOculto(usuarioId),
    () => false
  );
  if (oculto) return null;
  const { hechos, total } = avance(pasos);

  function ocultar() {
    try {
      localStorage.setItem(clave(usuarioId), "1");
    } catch {
      // sin localStorage se oculta solo hasta recargar
    }
    avisos.forEach((a) => a());
  }

  return (
    <section className={estilos.envoltura} aria-labelledby="titulo-primeros-pasos">
      <div className={estilos.tarjeta}>
        <div className={estilos.cabeza}>
          <h2 id="titulo-primeros-pasos">
            Dejá tu cuenta lista <span className={estilos.cuenta}>· {hechos} de {total}</span>
          </h2>
          <button type="button" className={estilos.ocultar} onClick={ocultar}>
            <i className="ti ti-eye-off" aria-hidden="true" /> Ocultar
          </button>
        </div>
        <div
          className={estilos.barra}
          role="progressbar"
          aria-label="Avance de los primeros pasos"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={hechos}
          aria-valuetext={`${hechos} de ${total} pasos hechos`}
        >
          <span style={{ width: `${(hechos / total) * 100}%` }} />
        </div>
        <ol className={estilos.pasos}>
          {pasos.map((p) => (
            <li key={p.id} className={p.hecho ? estilos.hecho : undefined} data-paso={p.id}>
              <i className={`ti ${p.hecho ? "ti-circle-check" : p.icono} ${estilos.icono}`} aria-hidden="true" />
              <span className={estilos.texto}>
                <strong>{p.texto}</strong>
                <span>{p.hecho ? "Listo." : p.ayuda}</span>
              </span>
              {!p.hecho && (
                <Link href={p.href} className={estilos.ir}>
                  Hacerlo <span className={estilos.oculto}>: {p.texto}</span>
                  <i className="ti ti-arrow-right" aria-hidden="true" />
                </Link>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
