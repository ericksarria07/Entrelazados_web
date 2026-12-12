// Sección «Verificaciones» del panel de administración (lib/verificacion.ts): los documentos que
// mandan los proveedores para la insignia «Verificado». Las pendientes primero (la más vieja
// arriba); se aprueban o se rechazan con un motivo que el proveedor lee. Las fotos se piden a
// /api/admin/verificaciones/[id]/foto/[tipo], que revisa la sesión: no tienen dirección pública.
"use client";
import { useState } from "react";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { useCargar, type Pagina } from "@/lib/cliente/cargar";
import { avisar, confirmar, pedirTexto } from "@/lib/cliente/avisos";
import type { VerificacionAdmin } from "@/lib/verificacion";
import { LARGO_MOTIVO_RECHAZO, TEXTO_ESTADO } from "@/lib/verificacion-reglas";
import Paginacion from "./Paginacion";

type Respuesta = Pagina<VerificacionAdmin> & { pendientes: number };
type Estado = "pendientes" | "revisadas";

const fecha = (f: string) => new Date(f).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short" });

export default function Verificaciones() {
  const [estado, setEstado] = useState<Estado>("pendientes");
  const [pagina, setPagina] = useState(1);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const { datos, error, recargar } = useCargar<Respuesta>(`/api/admin/verificaciones?estado=${estado}&pagina=${pagina}`);

  async function revisar(v: VerificacionAdmin, aprobar: boolean) {
    let motivo: string | null = null;
    if (aprobar) {
      const ok = await confirmar({
        titulo: `¿Verificar a ${v.nombre}?`,
        texto: "Sus publicaciones mostrarán la insignia «Verificado». Revisa que el nombre del documento coincida con la cuenta y con la selfie.",
        aceptar: "Verificar",
      });
      if (!ok) return;
    } else {
      motivo = await pedirTexto({
        titulo: `Rechazar la verificación de ${v.nombre}`,
        texto: "El proveedor leerá este motivo para saber qué corregir.",
        etiqueta: "Motivo",
        largo: LARGO_MOTIVO_RECHAZO,
        aceptar: "Rechazar",
        peligro: true,
      });
      if (motivo === null) return;
    }
    setOcupado(v.usuarioId);
    try {
      const res = await api(`/api/admin/verificaciones/${v.usuarioId}`, conJSON("PUT", aprobar ? { aprobar } : { aprobar, motivo }));
      if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo guardar la revisión."), true);
      avisar(((await res.json()) as { message: string }).message);
      recargar();
    } catch {
      avisar("No se pudo conectar al servidor. Intenta de nuevo en unos minutos.", true);
    } finally {
      setOcupado(null);
    }
  }

  function cambiarEstado(nuevo: Estado) {
    setEstado(nuevo);
    setPagina(1);
  }

  return (
    <section className="panel-section" id="verificaciones" aria-labelledby="titulo-verificaciones">
      <div className="panel-header">
        <h2 className="panel-title" id="titulo-verificaciones">
          <i className="ti ti-rosette-discount-check" aria-hidden="true" /> Verificaciones
          {datos && datos.pendientes > 0 && <span className="badge-status badge-inactivo">{datos.pendientes} pendientes</span>}
        </h2>
        <div className="denuncia-acciones" role="group" aria-label="Qué verificaciones ver">
          {(["pendientes", "revisadas"] as const).map((e) => (
            <button
              key={e}
              type="button"
              className={`btn-action ${estado === e ? "btn-submit" : "btn-neutro"}`}
              aria-pressed={estado === e}
              onClick={() => cambiarEstado(e)}
            >
              {e === "pendientes" ? "Pendientes" : "Revisadas"}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert">No se pudieron cargar las verificaciones.</p>}
      {datos && datos.total === 0 && (
        <p className="denuncia-vacia">{estado === "pendientes" ? "No hay verificaciones pendientes." : "Todavía no se ha revisado ninguna."}</p>
      )}
      <ul className="lista-denuncias">
        {datos?.datos.map((v) => (
          <li key={v.usuarioId} className={`denuncia${v.estado === "en-revision" ? " pendiente" : ""}`} data-verificacion={v.usuarioId}>
            <div className="denuncia-cabecera">
              <span className={`badge-status ${v.estado === "verificado" ? "badge-activo" : "badge-inactivo"}`}>{TEXTO_ESTADO[v.estado]}</span>
              <strong>{v.nombre || "Sin nombre"}</strong>
              <small>
                {v.correo}
                {v.enviada && <> · Enviada: {fecha(v.enviada)}</>}
              </small>
            </div>
            <p className="denuncia-nota">
              RUC registrado: {v.ruc || "no indicó"} · Nombre comercial: {v.nombreComercial || "no indicó"} · {v.departamento || "Sin departamento"}
            </p>
            {v.tieneFotos ? (
              <div className="verificacion-fotos">
                {(["identidad", "selfie"] as const).map((tipo) => (
                  <a key={tipo} href={`/api/admin/verificaciones/${v.usuarioId}/foto/${tipo}`} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- foto privada: la entrega la API con la sesión, no next/image */}
                    <img
                      src={`/api/admin/verificaciones/${v.usuarioId}/foto/${tipo}`}
                      alt={tipo === "identidad" ? `Cédula o RUC de ${v.nombre}` : `Selfie de ${v.nombre} con el documento`}
                      loading="lazy"
                    />
                    <span>{tipo === "identidad" ? "Cédula o RUC" : "Selfie"} (abrir en grande)</span>
                  </a>
                ))}
              </div>
            ) : (
              <p className="denuncia-nota">Las fotos ya se borraron (se guardan 30 días después de revisarlas).</p>
            )}
            {v.revisada && (
              <p className="denuncia-nota">
                Revisada el {fecha(v.revisada)}
                {v.revisor && <> por {v.revisor}</>}
                {v.motivo && <> · Motivo: {v.motivo}</>}
              </p>
            )}
            {v.estado === "en-revision" && (
              <div className="denuncia-acciones">
                <button type="button" className="btn-action btn-submit" disabled={ocupado === v.usuarioId} onClick={() => revisar(v, true)}>
                  <i className="ti ti-circle-check" aria-hidden="true" /> Verificar
                </button>
                <button type="button" className="btn-action btn-delete" disabled={ocupado === v.usuarioId} onClick={() => revisar(v, false)}>
                  <i className="ti ti-circle-x" aria-hidden="true" /> Rechazar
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
