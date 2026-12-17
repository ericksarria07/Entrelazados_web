// Editar una subasta propia sin pujas: la duración (días desde que abrió) y el precio mínimo.
// Cancelarla está en la tarjeta (Mercado.tsx). PATCH /api/subastas/[id], lib/subastas-reglas.ts
"use client";
import { useRef, useState } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { useFocoModal } from "@/lib/cliente/foco";
import { DIAS_SUBASTA } from "@/lib/ofertas-reglas";
import { diasDeDuracion } from "@/lib/subastas-reglas";
import type { Subasta } from "./tipos";

const OPCIONES_DIAS = Array.from({ length: DIAS_SUBASTA.maximo - DIAS_SUBASTA.minimo + 1 }, (_, i) => DIAS_SUBASTA.minimo + i);

function Formulario({ subasta, alCerrar, alGuardar }: { subasta: Subasta; alCerrar: () => void; alGuardar: () => void }) {
  const lote = String(subasta.TituloLote || "").replace(/^Lote Subasta:\s*/i, "");
  const [dias, setDias] = useState(String(subasta.FechaInicio ? diasDeDuracion(subasta.FechaInicio, subasta.FechaFin) : DIAS_SUBASTA.porDefecto));
  const [minimo, setMinimo] = useState(subasta.PrecioMinimo == null ? "" : String(parseFloat(String(subasta.PrecioMinimo))));
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const base = parseFloat(String(subasta.PrecioBase));

  async function guardar() {
    const valor = minimo.trim() === "" ? null : parseFloat(minimo);
    if (mostrar({ editarMinimo: valor !== null && !(valor > base) && `Debe ser mayor que el precio base (C$ ${base.toLocaleString()}) o quedar vacío.` })) return;
    setEnviando(true);
    try {
      const res = await api(`/api/subastas/${subasta.SubastaID}`, conJSON("PATCH", { dias: parseInt(dias, 10), precioMinimo: valor }));
      const r = (await res.json().catch(() => ({}))) as { message?: string; campo?: string };
      if (res.ok) {
        avisar(r.message || "Guardamos los cambios.");
        alGuardar();
      } else mostrar({ [r.campo === "precioMinimo" ? "editarMinimo" : r.campo === "dias" ? "editarDias" : "general"]: r.message || "No se pudo guardar." });
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Intentalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="modal-content" style={{ borderTopColor: "var(--color-terciario)" }}>
      <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
        &times;
      </button>
      <h3 id="encabezadoEditarSubasta" style={{ marginBottom: 6, color: "var(--color-secundario)", display: "flex", alignItems: "center", gap: 8 }}>
        <i className="ti ti-gavel" style={{ color: "var(--color-terciario)" }} aria-hidden="true" /> Editar subasta
      </h3>
      <p className="ayuda-form" style={{ marginBottom: 16 }}>
        «{lote}». Solo se puede cambiar mientras no tenga pujas.
      </p>

      <div className="form-group">
        <label className="form-label" htmlFor="editarDias">
          Duración desde que abrió
        </label>
        <select
          className="form-input"
          id="editarDias"
          style={{ height: 42 }}
          value={dias}
          onChange={(e) => (setDias(e.target.value), limpiar("editarDias"))}
          {...atributos("editarDias")}
        >
          {OPCIONES_DIAS.map((d) => (
            <option key={d} value={String(d)}>
              {d} {d === 1 ? "día" : "días"}
            </option>
          ))}
        </select>
        <ErrorCampo id="editarDias" errores={errores} />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="editarMinimo">
          Precio mínimo de venta (C$, opcional)
        </label>
        <input
          className="form-input"
          type="number"
          id="editarMinimo"
          min="1"
          step="0.01"
          placeholder="Sin precio mínimo"
          value={minimo}
          onChange={(e) => (setMinimo(e.target.value), limpiar("editarMinimo"))}
          aria-describedby="ayudaEditarMinimo"
          {...atributos("editarMinimo")}
        />
        <small className="ayuda-form" id="ayudaEditarMinimo">
          Si ninguna puja llega, no se vende. Quienes pujan solo ven que hay un mínimo, no el monto.
        </small>
        <ErrorCampo id="editarMinimo" errores={errores} />
      </div>

      <ErrorCampo id="general" errores={errores} />
      <button
        id="btnGuardarEdicionSubasta"
        className="btn-primary"
        style={{ backgroundColor: "var(--color-terciario)", width: "100%", marginTop: 10, padding: 12 }}
        disabled={enviando}
        onClick={guardar}
      >
        {enviando ? "Guardando…" : "Guardar cambios"}
      </button>
    </div>
  );
}

export default function ModalEditarSubasta({
  subasta,
  alCerrar,
  alGuardar,
}: {
  subasta: Subasta | null;
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  useFocoModal(caja, !!subasta);
  return (
    <div
      id="modalEditarSubasta"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoEditarSubasta"
      style={{ display: subasta ? "block" : "none" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      {/* key: el formulario empieza de cero con cada subasta */}
      {subasta && <Formulario key={subasta.SubastaID} subasta={subasta} alCerrar={alCerrar} alGuardar={alGuardar} />}
    </div>
  );
}
