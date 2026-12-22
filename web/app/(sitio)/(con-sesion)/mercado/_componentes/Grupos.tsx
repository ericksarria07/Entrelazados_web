// Pestaña «En grupo» del Mercado: las compras en grupo abiertas cerca (dentro de su radio) y las mías,
// con su avance. Se actualiza sola con el evento grupos:cambio (tiempo real).
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useEventoTiempoReal } from "@/componentes/sitio/ProveedorSitio";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar, confirmar, estampar } from "@/lib/cliente/avisos";
import { maximoPorTaller } from "@/lib/grupos-reglas";

type Grupo = {
  grupoId: number;
  ofertaId: number;
  titulo: string;
  unidad: string;
  proveedor: string;
  precioNormal: number;
  precioMeta: number;
  meta: number;
  cierre: string;
  talleres: number;
  lleva: number;
  falta: number;
  porcentaje: number;
  miCantidad: number | null;
  soyCreador: boolean;
  km: number | null;
};

const dinero = (n: number) => "C$ " + n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export default function Grupos({ visible, version }: { visible: boolean; version: number }) {
  const [grupos, setGrupos] = useState<Grupo[] | null>(null);
  const [error, setError] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const [cantidades, setCantidades] = useState<Record<number, string>>({});
  const [ocupado, setOcupado] = useState<number | null>(null);
  const recargar = useCallback(() => setRecarga((v) => v + 1), []);
  useEventoTiempoReal("grupos:cambio", recargar);

  useEffect(() => {
    if (!visible) return;
    let vigente = true;
    api("/api/grupos")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: Grupo[]) => {
        if (!vigente) return;
        setGrupos(d);
        setError(false);
      })
      .catch(() => vigente && setError(true));
    return () => {
      vigente = false;
    };
  }, [visible, version, recarga]);

  async function participar(g: Grupo) {
    const cantidad = cantidades[g.grupoId] ?? "";
    setOcupado(g.grupoId);
    try {
      const res = await api(`/api/grupos/${g.grupoId}/participacion`, conJSON(g.miCantidad === null ? "POST" : "PATCH", { cantidad }));
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return avisar(d.message || "No se pudo guardar tu cantidad.", true);
      if (d.lograda) estampar("¡Grupo logrado!");
      else avisar(g.miCantidad === null ? "Te sumaste a la compra en grupo." : "Cambiamos tu cantidad.");
      setCantidades((c) => ({ ...c, [g.grupoId]: "" }));
      recargar();
    } catch {
      avisar("Error de conexión con el servidor. Intentalo de nuevo.", true);
    } finally {
      setOcupado(null);
    }
  }

  async function dejar(g: Grupo) {
    const cancelar = g.soyCreador;
    const ok = await confirmar({
      titulo: cancelar ? "¿Cancelar la compra en grupo?" : "¿Salir de la compra en grupo?",
      texto: cancelar ? "Les avisamos a los demás talleres. No se compra nada." : "Tu cantidad deja de contar para la meta.",
      aceptar: cancelar ? "Cancelar el grupo" : "Salir",
      peligro: true,
    });
    if (!ok) return;
    setOcupado(g.grupoId);
    try {
      const res = await api(cancelar ? `/api/grupos/${g.grupoId}` : `/api/grupos/${g.grupoId}/participacion`, conJSON("DELETE"));
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return avisar(d.message || "No se pudo.", true);
      recargar();
    } catch {
      avisar("Error de conexión con el servidor. Intentalo de nuevo.", true);
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div id="tab-grupos" className="section" style={{ display: visible ? "block" : "none" }}>
      <div className="grupos-cabeza">
        <h2>Compras en grupo</h2>
        <p>
          Juntate con talleres cercanos para llegar al precio por cantidad. Abrí una desde una publicación con «Comprar en grupo». Si el grupo llega a la meta,
          a cada uno le sale su solicitud de compra con el precio rebajado; si no llega a tiempo, no se compra nada.
        </p>
      </div>
      {error ? (
        <p className="grupos-vacio" role="alert">
          No se pudieron cargar las compras en grupo. Intentá de nuevo en un momento.
        </p>
      ) : grupos === null ? (
        <p className="grupos-vacio">Cargando…</p>
      ) : grupos.length === 0 ? (
        <p className="grupos-vacio">Todavía no hay compras en grupo cerca de tu taller.</p>
      ) : (
        <ul className="grupos-lista">
          {grupos.map((g) => (
            <li key={g.grupoId} className="grupo-card" data-grupo={g.grupoId}>
              <div className="grupo-arriba">
                <div>
                  <Link href={`/publicacion/${g.ofertaId}`} className="grupo-titulo">
                    {g.titulo}
                  </Link>
                  <span className="grupo-sub">
                    {g.proveedor} · {g.cierre}
                    {g.km !== null && !g.soyCreador ? ` · abierta a ${numero(g.km)} km` : ""}
                  </span>
                </div>
                <span className="etiqueta-cuero">
                  {dinero(g.precioMeta)} c/u <s>{dinero(g.precioNormal)}</s>
                </span>
              </div>
              <div
                className="grupo-barra"
                role="progressbar"
                aria-label={`Avance de la compra en grupo de ${g.titulo}`}
                aria-valuemin={0}
                aria-valuemax={g.meta}
                aria-valuenow={g.lleva}
                aria-valuetext={`${numero(g.lleva)} de ${numero(g.meta)} ${g.unidad}`}
              >
                <span style={{ width: `${g.porcentaje}%` }} />
              </div>
              <p className="grupo-avance">
                <strong>
                  {numero(g.lleva)} de {numero(g.meta)}
                </strong>{" "}
                ({g.unidad}) · {g.talleres} {g.talleres === 1 ? "taller" : "talleres"} · faltan {numero(g.falta)}
                {g.miCantidad !== null && <> · vos: {numero(g.miCantidad)}</>}
              </p>
              <form
                className="grupo-acciones"
                onSubmit={(e) => {
                  e.preventDefault();
                  participar(g);
                }}
              >
                <label htmlFor={`cantidad-grupo-${g.grupoId}`}>
                  {g.miCantidad === null ? "¿Cuánto querés?" : "Cambiar mi cantidad"} (hasta {numero(maximoPorTaller(g.meta))})
                </label>
                <input
                  id={`cantidad-grupo-${g.grupoId}`}
                  className="form-input"
                  inputMode="decimal"
                  autoComplete="off"
                  maxLength={9}
                  placeholder={g.miCantidad === null ? String(Math.min(g.falta, maximoPorTaller(g.meta))) : String(g.miCantidad)}
                  value={cantidades[g.grupoId] ?? ""}
                  onChange={(e) => setCantidades((c) => ({ ...c, [g.grupoId]: e.target.value }))}
                />
                <button type="submit" className="btn-sm cta" disabled={ocupado === g.grupoId || !(cantidades[g.grupoId] ?? "").trim()}>
                  <i className="ti ti-users-plus" aria-hidden="true" /> {g.miCantidad === null ? "Sumarme" : "Guardar"}
                </button>
                {g.miCantidad !== null && (
                  <button type="button" className="btn-sm enlace-boton" disabled={ocupado === g.grupoId} onClick={() => dejar(g)}>
                    {g.soyCreador ? "Cancelar el grupo" : "Salir"}
                  </button>
                )}
              </form>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
