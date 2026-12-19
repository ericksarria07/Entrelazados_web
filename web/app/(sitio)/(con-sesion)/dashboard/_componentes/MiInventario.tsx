// «Mi inventario» en el dashboard del emprendedor: cuánto tiene de cada material de la calculadora y
// desde cuánto avisarle. Las compras completadas se suman solas (lib/inventario.ts); lo fabricado se
// descuenta desde la calculadora; aquí se corrige a mano.
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";

type Fila = { material: string; nombre: string; unidad: string; cantidad: number; minimo: number | null };
type Movimiento = { material: string; cambio: number; motivo: "Compra" | "Fabricado" | "Ajuste"; proveedor: string | null; fecha: string };
type Datos = { materiales: Fila[]; movimientos: Movimiento[] };

const UNIDAD: Record<string, string> = { pie2: "pie²", par: "pares", m: "metros", g: "gramos", unidad: "piezas" };
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });
const MOTIVO: Record<Movimiento["motivo"], string> = { Compra: "compra", Fabricado: "fabricado", Ajuste: "ajuste a mano" };

export default function MiInventario() {
  const [datos, setDatos] = useState<Datos | null>(null);
  // Lo que el taller está escribiendo, por material (texto tal cual)
  const [editando, setEditando] = useState<Record<string, { cantidad: string; minimo: string }>>({});
  const [guardando, setGuardando] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api("/api/inventario")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Datos | null) => d && setDatos(d))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(cargar, 0);
    return () => clearTimeout(t);
  }, [cargar]);

  if (!datos) return null;
  const nombreDe = (m: string) => datos.materiales.find((f) => f.material === m);
  const valor = (f: Fila) => editando[f.material] ?? { cantidad: String(f.cantidad), minimo: f.minimo === null ? "" : String(f.minimo) };
  const cambiado = (f: Fila) => {
    const v = valor(f);
    return Number(v.cantidad) !== f.cantidad || (v.minimo === "" ? null : Number(v.minimo)) !== f.minimo;
  };

  async function guardar(f: Fila) {
    const v = valor(f);
    setGuardando(f.material);
    try {
      const res = await api(`/api/inventario/${f.material}`, conJSON("PUT", { cantidad: v.cantidad, minimo: v.minimo }));
      if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo guardar."), true);
      setDatos((await res.json()) as Datos);
      setEditando((a) => Object.fromEntries(Object.entries(a).filter(([m]) => m !== f.material)));
      avisar(`${f.nombre}: guardado.`);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setGuardando(null);
    }
  }

  const bajos = datos.materiales.filter((f) => f.minimo !== null && f.cantidad < f.minimo).length;
  return (
    <article className="card" id="cardInventario">
      <div className="card-cabecera">
        <div>
          <h2>
            <i className="ti ti-packages" aria-hidden="true" /> Mi inventario
          </h2>
          <p className="card-sub">
            Lo que tenés en el taller. Las compras completadas se suman solas; lo que fabricás se descuenta desde la calculadora.
            {bajos > 0 && <strong className="inv-alerta"> {bajos === 1 ? "1 material está" : `${bajos} materiales están`} bajo tu mínimo.</strong>}
          </p>
        </div>
        <Link href="/calculadora" className="btn btn-ghost">
          <i className="ti ti-calculator" aria-hidden="true" /> Calculadora
        </Link>
      </div>
      <div className="tabla-scroll">
        <table className="tabla-inventario">
          <caption className="sr-only">Material que tengo y mínimo para avisarme</caption>
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Tengo</th>
              <th scope="col">Avisarme bajo</th>
              <th scope="col">
                <span className="sr-only">Guardar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {datos.materiales.map((f) => {
              const v = valor(f);
              const bajo = f.minimo !== null && f.cantidad < f.minimo;
              return (
                <tr key={f.material} data-inventario={f.material} className={bajo ? "inv-bajo" : undefined}>
                  <th scope="row">
                    {f.nombre}
                    {bajo && <span className="inv-etiqueta">bajo el mínimo</span>}
                  </th>
                  <td>
                    <label className="inv-campo">
                      <input
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="any"
                        className="form-control"
                        aria-label={`${f.nombre}: cuánto tengo`}
                        value={v.cantidad}
                        onChange={(e) => setEditando((a) => ({ ...a, [f.material]: { ...v, cantidad: e.target.value } }))}
                      />
                      <span>{UNIDAD[f.unidad]}</span>
                    </label>
                  </td>
                  <td>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      className="form-control"
                      aria-label={`${f.nombre}: avisarme cuando baje de`}
                      placeholder="Sin aviso"
                      value={v.minimo}
                      onChange={(e) => setEditando((a) => ({ ...a, [f.material]: { ...v, minimo: e.target.value } }))}
                    />
                  </td>
                  <td>
                    {cambiado(f) && (
                      <button type="button" className="btn btn-ghost btn-sm" disabled={guardando === f.material} onClick={() => guardar(f)}>
                        {guardando === f.material ? "Guardando…" : "Guardar"}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {datos.movimientos.length > 0 && (
        <details className="inv-movimientos">
          <summary>Últimos movimientos</summary>
          <ul>
            {datos.movimientos.map((m, i) => {
              const f = nombreDe(m.material);
              return (
                <li key={i}>
                  <strong className={m.cambio > 0 ? "inv-mas" : "inv-menos"}>
                    {m.cambio > 0 ? "+" : "−"}
                    {numero(Math.abs(m.cambio))} {UNIDAD[f?.unidad ?? ""]}
                  </strong>{" "}
                  {f?.nombre.toLowerCase()} · {MOTIVO[m.motivo]}
                  {m.proveedor ? ` a ${m.proveedor}` : ""} · {new Date(m.fecha).toLocaleDateString("es-NI", { day: "numeric", month: "short" })}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </article>
  );
}
