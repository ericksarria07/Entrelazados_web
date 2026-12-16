// Solicitar la compra de una oferta: cantidad, total y confirmación.
// El precio y el total definitivos los calcula el servidor (lib/compras.ts).
"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { estampar } from "@/lib/cliente/avisos";
import { useFocoModal } from "@/lib/cliente/foco";
import { CANTIDAD_MAXIMA, leerCantidad, totalCompra } from "@/lib/compras-reglas";
import { leerPrecioPropuesto } from "@/lib/negociacion-reglas";
import { type Escalon, precioPorCantidad, textoEscalon } from "@/lib/volumen-reglas";
import type { Oferta } from "./tipos";

const dinero = (n: number) => "C$ " + n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function ModalCompra({
  oferta,
  cantidadInicial = null,
  alCerrar,
  alEnviar,
}: {
  oferta: Oferta;
  cantidadInicial?: number | null; // Volver a pedir: la misma cantidad de la compra anterior
  alCerrar: () => void;
  alEnviar: () => void;
}) {
  const [texto, setTexto] = useState(cantidadInicial ? String(cantidadInicial) : "1");
  const [precio, setPrecio] = useState(Number(oferta.Precio));
  const [escalones, setEscalones] = useState<Escalon[]>(oferta.EscalonesPrecio ?? []);
  const [disponible, setDisponible] = useState(oferta.CantidadDisponible ?? null);
  const [error, setError] = useState("");
  // Negociar: el comprador puede proponer otro precio por unidad (null = no quiere proponer)
  const [propuesta, setPropuesta] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const seguir = useRef<HTMLAnchorElement>(null);
  useFocoModal(caja, true);
  // El formulario desaparece al enviarla: el foco pasa al enlace que queda
  useEffect(() => {
    if (enviada) seguir.current?.focus();
  }, [enviada]);

  const cantidad = leerCantidad(texto);
  // Precio por volumen: el escalón más alto que alcanza la cantidad, o el precio normal
  const aplicado = precioPorCantidad(precio, escalones, cantidad ?? 0);
  const propuestaLeida = propuesta !== null && propuesta.trim() !== "" ? leerPrecioPropuesto(propuesta, aplicado.precio) : null;

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (!cantidad) {
      setError(`Escribe una cantidad mayor que 0 y de hasta ${CANTIDAD_MAXIMA.toLocaleString("es-NI")}, con 2 decimales como máximo.`);
      return;
    }
    if (propuestaLeida && "error" in propuestaLeida) {
      setError(propuestaLeida.error);
      document.getElementById("compraPropuesta")?.focus();
      return;
    }
    setEnviando(true);
    setError("");
    try {
      const res = await api(`/api/ofertas/${Number(oferta.OfertaID)}/compra`, conJSON("POST", {
          cantidad,
          precioVisto: precio,
          precioUnitarioVisto: aplicado.precio,
          precioPropuesto: propuestaLeida && "precio" in propuestaLeida ? propuestaLeida.precio : null,
        }));
      const r = (await res.json().catch(() => ({}))) as { message?: string; precio?: number; escalones?: Escalon[]; disponible?: number };
      if (res.ok) {
        estampar("Enviado");
        setEnviada(true);
        alEnviar();
        return;
      }
      if (r.precio) setPrecio(r.precio); // el proveedor lo cambió: se muestra el total nuevo
      if (Array.isArray(r.escalones)) setEscalones(r.escalones);
      if (typeof r.disponible === "number") setDisponible(r.disponible);
      setError(r.message || "No se pudo enviar la solicitud.");
    } catch {
      setError("Error de conexión con el servidor. Inténtalo de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      id="modalCompra"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoModalCompra"
      style={{ display: "block" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      <div className="modal-content">
        <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
          &times;
        </button>
        <h3
          id="encabezadoModalCompra"
          style={{ marginBottom: 18, color: "var(--color-secundario)", display: "flex", alignItems: "center", gap: 8 }}
        >
          <i className="ti ti-shopping-cart" style={{ color: "var(--color-principal)" }} aria-hidden="true" />{" "}
          {enviada ? "Solicitud enviada" : "Solicitar compra"}
        </h3>

        {enviada ? (
          <div role="status">
            <p className="compra-texto">
              {oferta.NombreProveedor || "El proveedor"} ya recibió tu solicitud de «{oferta.TituloMaterial}». Te avisaremos cuando responda.
            </p>
            <Link ref={seguir} href="/dashboard" className="btn-primary compra-enviar">
              Ver mis compras
            </Link>
          </div>
        ) : (
          <form onSubmit={enviar} noValidate>
            <p className="compra-texto">
              <strong>{oferta.TituloMaterial}</strong>
              <br />
              {dinero(precio)} · {oferta.UnidadMedida}
              {escalones.map((e) => (
                <span key={e.desde} className="compra-escalon">
                  <br />
                  {textoEscalon(e)}
                </span>
              ))}
              {disponible !== null && (
                <>
                  <br />
                  <span id="compraQuedan">Quedan {disponible.toLocaleString("es-NI", { maximumFractionDigits: 2 })}</span>
                </>
              )}
            </p>
            <div className="form-group">
              <label className="form-label" htmlFor="compraCantidad">
                Cantidad
              </label>
              <input
                className="form-input"
                type="text"
                inputMode="decimal"
                id="compraCantidad"
                autoComplete="off"
                maxLength={9}
                value={texto}
                aria-invalid={!!error && !cantidad}
                aria-describedby="compraError compraNota"
                onChange={(e) => {
                  setTexto(e.target.value);
                  setError("");
                }}
              />
            </div>
            <p className="compra-total">
              <span>Total</span>
              <strong id="compraTotal" aria-live="polite">
                {cantidad ? dinero(totalCompra(aplicado.precio, cantidad)) : "—"}
              </strong>
            </p>
            {cantidad && aplicado.escalon && (
              <p className="compra-aplicado" id="compraPrecioAplicado" aria-live="polite">
                <i className="ti ti-discount" aria-hidden="true" /> Precio por cantidad: {dinero(aplicado.precio)} c/u (en vez de {dinero(precio)})
              </p>
            )}
            {propuesta === null ? (
              <button type="button" className="btn-sm" id="btnProponerPrecio" onClick={() => setPropuesta("")}>
                <i className="ti ti-arrows-exchange" aria-hidden="true" /> Proponer otro precio por unidad
              </button>
            ) : (
              <div className="form-group compra-propuesta">
                <label className="form-label" htmlFor="compraPropuesta">
                  Tu precio por unidad (C$)
                </label>
                <input
                  className="form-input"
                  type="text"
                  inputMode="decimal"
                  id="compraPropuesta"
                  autoComplete="off"
                  maxLength={12}
                  placeholder={`Menos de ${dinero(aplicado.precio)}`}
                  value={propuesta}
                  aria-describedby="compraPropuestaAyuda"
                  onChange={(e) => {
                    setPropuesta(e.target.value);
                    setError("");
                  }}
                />
                <p className="ayuda-form" id="compraPropuestaAyuda" aria-live="polite">
                  {cantidad && propuestaLeida && "precio" in propuestaLeida
                    ? `Total con tu precio: ${dinero(totalCompra(propuestaLeida.precio, cantidad))}. `
                    : ""}
                  El proveedor puede aceptarlo, rechazarlo o proponerte otro (hasta 3 propuestas en total).
                </p>
                <button type="button" className="btn-sm" id="btnQuitarPropuesta" onClick={() => setPropuesta(null)}>
                  No proponer precio
                </button>
              </div>
            )}
            <p id="compraError" className="compra-error" role="alert">
              {error}
            </p>
            <p id="compraNota" className="ayuda-form">
              Todavía no pagas nada. Si el proveedor acepta, acuerdan el pago y la entrega por el chat.
            </p>
            <button type="submit" id="btnEnviarCompra" className="btn-primary compra-enviar" disabled={enviando}>
              {enviando ? "Enviando…" : "Enviar solicitud"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
