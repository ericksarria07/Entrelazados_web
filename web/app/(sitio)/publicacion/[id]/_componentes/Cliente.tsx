"use client";
// Partes con estado de /publicacion/[id]: la galería de fotos y el botón Compartir
import { useState } from "react";
import FotoOferta from "@/componentes/FotoOferta";
import { mostrarTexto } from "@/lib/cliente/avisos";
import PortadaMaterial from "@/componentes/sitio/PortadaMaterial";

export function Galeria({ fotos, titulo, categoria }: { fotos: string[]; titulo: string; categoria: string }) {
  const [actual, setActual] = useState(0);
  const [rota, setRota] = useState<Record<number, boolean>>({});
  if (!fotos.length) {
    return (
      <div className="galeria-vacia" aria-hidden="true">
        <PortadaMaterial categoria={categoria} tamano="grande" />
      </div>
    );
  }
  return (
    <div className="galeria">
      <div className="galeria-principal">
        {rota[actual] ? (
          <i className="ti ti-photo-off" aria-label="No se pudo cargar la foto" />
        ) : (
          <FotoOferta
            key={fotos[actual]}
            src={fotos[actual]}
            alt={`Foto ${actual + 1} de ${fotos.length} de ${titulo}`}
            fill
            sizes="(max-width: 700px) 100vw, 480px"
            priority
            onError={() => setRota((r) => ({ ...r, [actual]: true }))}
          />
        )}
      </div>
      {fotos.length > 1 && (
        <div className="galeria-miniaturas" role="group" aria-label="Fotos">
          {fotos.map((f, i) => (
            <button
              type="button"
              key={f}
              aria-label={`Ver la foto ${i + 1}`}
              aria-pressed={i === actual}
              onClick={() => setActual(i)}
            >
              <FotoOferta src={f} alt="" width={64} height={64} sizes="64px" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Compartir({ titulo }: { titulo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function compartir() {
    const url = `${window.location.origin}${window.location.pathname}`;
    const datos = { title: `${titulo} en EntreLazados`, text: `Mirá «${titulo}» en EntreLazados`, url };
    try {
      if (navigator.share) return await navigator.share(datos);
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return; // cerró el menú de compartir
      await mostrarTexto("Copia el enlace", "Enlace de la publicación", url);
    }
  }
  return (
    <button type="button" className="btn-sm" id="btn-compartir-publicacion" onClick={compartir}>
      <i className={`ti ${copiado ? "ti-check" : "ti-share"}`} aria-hidden="true" /> {copiado ? "Enlace copiado" : "Compartir"}
    </button>
  );
}
