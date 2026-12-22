// Abrir una compra en grupo sobre una publicación con precio por cantidad: a qué escalón apuntar,
// mi cantidad, el plazo y el radio. La meta y el precio los confirma el servidor (lib/grupos.ts).
"use client";
import { type FormEvent, useRef, useState } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { estampar } from "@/lib/cliente/avisos";
import { useFocoModal } from "@/lib/cliente/foco";
import { leerCantidad } from "@/lib/compras-reglas";
import { DIAS_GRUPO, maximoPorTaller, RADIO_GRUPO } from "@/lib/grupos-reglas";
import type { Oferta } from "./tipos";

const dinero = (n: number) => "C$ " + n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export default function ModalGrupo({ oferta, alCerrar, alAbrir }: { oferta: Oferta; alCerrar: () => void; alAbrir: () => void }) {
  const escalones = oferta.EscalonesPrecio ?? [];
  const [desde, setDesde] = useState(String(escalones[escalones.length - 1]?.desde ?? ""));
  const [cantidad, setCantidad] = useState("");
  const [dias, setDias] = useState(String(DIAS_GRUPO.porDefecto));
  const [radio, setRadio] = useState(String(RADIO_GRUPO.porDefecto));
  const [error, setError] = useState<{ texto: string; campo?: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useFocoModal(caja, true);

  const escalon = escalones.find((e) => String(e.desde) === desde);
  const mia = leerCantidad(cantidad);
  const ahorro = escalon && mia ? (Number(oferta.Precio) - escalon.precio) * mia : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const res = await api("/api/grupos", conJSON("POST", { ofertaId: Number(oferta.OfertaID), escalon: Number(desde), cantidad, dias: Number(dias), radioKm: Number(radio) }));
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError({ texto: d.message || "No se pudo abrir la compra en grupo.", campo: d.campo });
      estampar("Grupo abierto");
      alAbrir();
    } catch {
      setError({ texto: "Error de conexión con el servidor. Intentalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  const errorDe = (campo: string) => (error?.campo === campo ? error.texto : null);

  return (
    <div
      id="modalGrupo"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoModalGrupo"
      style={{ display: "block" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      <div className="modal-content">
        <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
          &times;
        </button>
        <h3 id="encabezadoModalGrupo" style={{ marginBottom: 12, color: "var(--color-secundario)", display: "flex", alignItems: "center", gap: 8 }}>
          <i className="ti ti-users-group" style={{ color: "var(--color-principal)" }} aria-hidden="true" /> Comprar en grupo
        </h3>
        <p className="compra-texto">
          Juntate con talleres cercanos para llegar al precio por cantidad de <strong>{oferta.TituloMaterial}</strong>. Si al cerrar el plazo no llegan,
          no se compra nada.
        </p>
        <form onSubmit={enviar} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="grupoEscalon">
              Precio al que apuntan
            </label>
            <select className="form-input" id="grupoEscalon" value={desde} onChange={(e) => setDesde(e.target.value)}>
              {escalones.map((e) => (
                <option key={e.desde} value={e.desde}>
                  Juntar {numero(e.desde)} y pagar {dinero(e.precio)} c/u
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="grupoCantidad">
              ¿Cuánto querés vos? ({oferta.UnidadMedida})
            </label>
            <input
              className="form-input"
              id="grupoCantidad"
              inputMode="decimal"
              autoComplete="off"
              maxLength={9}
              value={cantidad}
              onChange={(e) => setCantidad(e.target.value)}
              aria-invalid={!!errorDe("cantidad") || undefined}
              aria-describedby={errorDe("cantidad") ? "grupoCantidad-error" : "grupoCantidad-maximo"}
            />
            {escalon && (
              <p id="grupoCantidad-maximo" className="compra-nota">
                Cada taller puede pedir hasta {numero(maximoPorTaller(escalon.desde))}.
              </p>
            )}
            {errorDe("cantidad") && (
              <p id="grupoCantidad-error" className="error-campo" role="alert">
                <i className="ti ti-alert-circle" aria-hidden="true" /> {errorDe("cantidad")}
              </p>
            )}
            {ahorro !== null && ahorro > 0 && (
              <p className="compra-aplicado">
                <i className="ti ti-discount" aria-hidden="true" /> Si se logra, te ahorrás {dinero(ahorro)}.
              </p>
            )}
          </div>
          <div className="grupo-fila">
            <div className="form-group">
              <label className="form-label" htmlFor="grupoDias">
                Plazo
              </label>
              <select className="form-input" id="grupoDias" value={dias} onChange={(e) => setDias(e.target.value)}>
                {[3, 5, 7, 10, 14].map((d) => (
                  <option key={d} value={d}>
                    {d} días
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="grupoRadio">
                Talleres a
              </label>
              <select className="form-input" id="grupoRadio" value={radio} onChange={(e) => setRadio(e.target.value)}>
                {[10, 20, 30, 50, 100].map((r) => (
                  <option key={r} value={r}>
                    {r} km o menos
                  </option>
                ))}
              </select>
            </div>
          </div>
          {error && !error.campo && (
            <p className="error-campo general" role="alert">
              <i className="ti ti-alert-circle" aria-hidden="true" /> {error.texto}
            </p>
          )}
          {error?.campo && error.campo !== "cantidad" && (
            <p className="error-campo general" role="alert">
              <i className="ti ti-alert-circle" aria-hidden="true" /> {error.texto}
            </p>
          )}
          <button type="submit" className="btn-primary compra-enviar" disabled={enviando}>
            <i className="ti ti-users-group" aria-hidden="true" /> {enviando ? "Abriendo…" : "Abrir la compra en grupo"}
          </button>
          <p className="compra-nota">Les avisamos a los talleres cercanos. Nadie ve quién participa; el proveedor lo sabe recién cuando se logra.</p>
        </form>
      </div>
    </div>
  );
}
