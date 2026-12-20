// Sección «Errores del servidor» del panel de administración (lib/errores.ts): los errores que el
// servidor no esperaba, agrupados (el mismo error suma veces). Marcar uno como resuelto lo saca de
// la lista; si vuelve a pasar, aparece otra vez y llega un aviso nuevo por correo.
"use client";
import { useState } from "react";
import { api, mensajeDeError } from "@/lib/cliente/api";
import { useCargar, type Pagina } from "@/lib/cliente/cargar";
import { avisar } from "@/lib/cliente/avisos";
import type { ErrorServidor } from "@/lib/errores-admin";
import Paginacion from "./Paginacion";

type Respuesta = Pagina<ErrorServidor> & { abiertos: number };
type Estado = "abiertos" | "resueltos";

const fecha = (f: string) => new Date(f).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short" });

export default function Errores() {
  const [estado, setEstado] = useState<Estado>("abiertos");
  const [pagina, setPagina] = useState(1);
  const { datos, error, recargar } = useCargar<Respuesta>(`/api/admin/errores?estado=${estado}&pagina=${pagina}`);

  async function resolver(e: ErrorServidor) {
    const res = await api(`/api/admin/errores/${e.id}/resuelto`, { method: "PUT" });
    if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo marcar como resuelto."), true);
    avisar("Error marcado como resuelto.");
    recargar();
  }

  function cambiarEstado(nuevo: Estado) {
    setEstado(nuevo);
    setPagina(1);
  }

  return (
    <section className="panel-section" id="errores" aria-labelledby="titulo-errores">
      <div className="panel-header">
        <h2 className="panel-title" id="titulo-errores">
          <i className="ti ti-bug" aria-hidden="true" /> Errores del servidor
          {datos && datos.abiertos > 0 && <span className="badge-status badge-inactivo">{datos.abiertos} abiertos</span>}
        </h2>
        <div className="denuncia-acciones" role="group" aria-label="Qué errores ver">
          {(["abiertos", "resueltos"] as const).map((e) => (
            <button
              key={e}
              type="button"
              className={`btn-action ${estado === e ? "btn-submit" : "btn-neutro"}`}
              aria-pressed={estado === e}
              onClick={() => cambiarEstado(e)}
            >
              {e === "abiertos" ? "Abiertos" : "Resueltos"}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert">No se pudieron cargar los errores.</p>}
      {datos && datos.total === 0 && (
        <p className="denuncia-vacia">{estado === "abiertos" ? "No hay errores abiertos." : "No hay errores resueltos."}</p>
      )}
      <ul className="lista-denuncias">
        {datos?.datos.map((e) => (
          <li key={e.id} className={`denuncia${e.resuelto ? "" : " pendiente"}`} data-error={e.id}>
            <div className="denuncia-cabecera">
              <span className={`badge-status ${e.resuelto ? "badge-activo" : "badge-inactivo"}`}>
                {e.veces === 1 ? "1 vez" : `${e.veces} veces`}
              </span>
              <strong>
                {e.metodo} {e.ruta}
              </strong>
              <small>Última: {fecha(e.ultimaVez)}</small>
            </div>
            <blockquote className="denuncia-detalle">{e.mensaje}</blockquote>
            <p className="denuncia-nota">
              Primera vez: {fecha(e.primeraVez)} · {e.avisado ? "Avisado por correo" : "Se avisa en la próxima hora"}
              {e.resuelto && <> · Resuelto el {fecha(e.resuelto)}</>}
            </p>
            {e.pila && (
              <details>
                <summary>Ver dónde pasó</summary>
                <pre className="denuncia-copia error-pila">{e.pila}</pre>
              </details>
            )}
            {!e.resuelto && (
              <div className="denuncia-acciones">
                <button type="button" className="btn-action btn-submit" onClick={() => resolver(e)}>
                  <i className="ti ti-circle-check" aria-hidden="true" /> Marcar como resuelto
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Paginacion datos={datos} ir={setPagina} />
    </section>
  );
}
