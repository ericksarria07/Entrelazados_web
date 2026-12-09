// Sección «Denuncias» del panel de administración: las pendientes primero, con una copia de
// lo denunciado. Cerrarla avisa a quien denunció (sin decirle qué se decidió). Suspender la
// cuenta o retirar la publicación usa las mismas rutas que el resto del panel.
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar, confirmar, pedirTexto } from "@/lib/cliente/avisos";
import { type CopiaDenuncia, type DenunciaAdmin, LARGO_NOTA, MOTIVOS } from "@/lib/denuncias-reglas";

type Respuesta = { datos: DenunciaAdmin[]; total: number; pagina: number; paginas: number; pendientes: number };

const QUE = { Publicacion: "Publicación", Persona: "Perfil", Conversacion: "Conversación" } as const;
const fecha = (f: string) => new Date(f).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short" });

function Copia({ copia, nombre }: { copia: CopiaDenuncia | null; nombre: string }) {
  if (!copia) return <p className="denuncia-sin-copia">La copia ya se borró.</p>;
  if ("mensajes" in copia)
    return (
      <ol className="denuncia-mensajes">
        {copia.mensajes.map((m, i) => (
          <li key={i} className={m.suyo ? "suyo" : ""}>
            <strong>{m.suyo ? nombre : "Quien denunció"}</strong> <small>{fecha(m.fecha)}</small>
            {m.texto && <p>{m.texto}</p>}
            {m.foto && (
              <p>
                <a href={m.foto} target="_blank" rel="noopener noreferrer">
                  <i className="ti ti-photo" aria-hidden="true" /> Ver la foto que envió
                </a>
              </p>
            )}
          </li>
        ))}
      </ol>
    );
  if ("titulo" in copia)
    return (
      <div className="denuncia-copia">
        <strong>{copia.titulo}</strong> · C$ {copia.precio} {copia.unidad}
        {copia.descripcion && <p>{copia.descripcion}</p>}
      </div>
    );
  return (
    <div className="denuncia-copia">
      <strong>{copia.nombre}</strong>
      {copia.descripcion && <p>{copia.descripcion}</p>}
    </div>
  );
}

export default function Denuncias() {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    api(`/api/admin/denuncias?pagina=${pagina}`)
      .then((r) => (r.ok ? (r.json() as Promise<Respuesta>) : Promise.reject()))
      .then((d) => {
        if (!vivo) return;
        setDatos(d);
        setError(false);
      })
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [pagina, version]);

  async function cerrar(d: DenunciaAdmin, estado: "Resuelta" | "Descartada") {
    const nota = await pedirTexto({
      titulo: estado === "Resuelta" ? "Marcar como resuelta" : "Descartar la denuncia",
      texto: "Quien denunció recibe un aviso de que la revisamos, sin la decisión ni esta nota.",
      etiqueta: "Nota interna (opcional)",
      largo: LARGO_NOTA,
      aceptar: estado === "Resuelta" ? "Marcar como resuelta" : "Descartar",
    });
    if (nota === null) return;
    const res = await api(`/api/admin/denuncias/${d.id}`, conJSON("PUT", { estado, nota }));
    if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo cerrar la denuncia."), true);
    avisar(estado === "Resuelta" ? "Denuncia resuelta." : "Denuncia descartada.");
    recargar();
  }

  async function suspender(d: DenunciaAdmin) {
    const seguir = await confirmar({
      titulo: `¿Suspender la cuenta de ${d.denunciado}?`,
      texto: "No podrá entrar al sitio hasta que la actives otra vez en «Gestión de usuarios». La denuncia sigue pendiente hasta que la cierres.",
      aceptar: "Suspender",
      peligro: true,
    });
    if (!seguir) return;
    const res = await api(`/api/admin/usuarios/${d.denunciadoId}/estado`, conJSON("PUT", { nuevoEstado: "Suspendido" }));
    if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo suspender la cuenta."), true);
    avisar("Cuenta suspendida.");
    recargar();
  }

  async function retirar(d: DenunciaAdmin) {
    const seguir = await confirmar({
      titulo: "¿Retirar esta publicación?",
      texto: "Se borra del Mercado. Si su subasta tenía pujas, se cancela y se avisa a quienes pujaron.",
      aceptar: "Retirar publicación",
      peligro: true,
    });
    if (!seguir) return;
    const res = await api(`/api/admin/ofertas/${d.ofertaId}`, { method: "DELETE" });
    if (!res.ok) return avisar(await mensajeDeError(res, "No se pudo retirar la publicación."), true);
    avisar("Publicación retirada.");
    recargar();
  }

  return (
    <section className="panel-section" id="denuncias" aria-labelledby="titulo-denuncias">
      <div className="panel-header">
        <h2 className="panel-title" id="titulo-denuncias">
          <i className="ti ti-flag" aria-hidden="true" /> Denuncias
          {datos && datos.pendientes > 0 && <span className="badge-status badge-inactivo">{datos.pendientes} pendientes</span>}
        </h2>
      </div>
      {error && <p role="alert">No se pudieron cargar las denuncias.</p>}
      {datos && datos.total === 0 && <p className="denuncia-vacia">No hay denuncias.</p>}
      <ul className="lista-denuncias">
        {datos?.datos.map((d) => {
          const pendiente = d.estado === "Pendiente";
          return (
            <li key={d.id} className={`denuncia${pendiente ? " pendiente" : ""}`} data-denuncia={d.id}>
              <div className="denuncia-cabecera">
                <span className={`badge-status ${pendiente ? "badge-inactivo" : d.estado === "Resuelta" ? "badge-activo" : "badge-suspendido"}`}>
                  {d.estado}
                </span>
                <strong>
                  {QUE[d.tipo]} · {MOTIVOS[d.motivo]}
                </strong>
                <small>{fecha(d.creada)}</small>
              </div>
              <p className="denuncia-personas">
                Contra{" "}
                {d.cuentaEliminada ? (
                  <em>cuenta eliminada</em>
                ) : (
                  <Link href={`/perfil-publico?id=${d.denunciadoId}`}>{d.denunciado}</Link>
                )}
                {d.estadoCuenta === "Suspendido" && " (suspendida)"} ·{" "}
                {d.personasQueDenunciaron === 1 ? "1 persona la denunció" : `${d.personasQueDenunciaron} personas la denunciaron`}
                <br />
                Denunció: {d.denunciante ?? <em>cuenta eliminada</em>}
              </p>
              {d.detalle && <blockquote className="denuncia-detalle">{d.detalle}</blockquote>}
              <details>
                <summary>Ver lo denunciado</summary>
                <Copia copia={d.copia} nombre={d.denunciado} />
              </details>
              {!pendiente && (
                <p className="denuncia-nota">
                  Revisada el {fecha(d.revisada!)}
                  {d.nota && <> · Nota: {d.nota}</>}
                </p>
              )}
              {pendiente && (
                <div className="denuncia-acciones">
                  <button type="button" className="btn-action btn-submit" onClick={() => cerrar(d, "Resuelta")}>
                    <i className="ti ti-circle-check" aria-hidden="true" /> Resuelta
                  </button>
                  <button type="button" className="btn-action btn-neutro" onClick={() => cerrar(d, "Descartada")}>
                    <i className="ti ti-x" aria-hidden="true" /> Descartar
                  </button>
                  {!d.cuentaEliminada && d.estadoCuenta !== "Suspendido" && (
                    <button type="button" className="btn-action btn-delete" onClick={() => suspender(d)}>
                      <i className="ti ti-user-off" aria-hidden="true" /> Suspender cuenta
                    </button>
                  )}
                  {d.ofertaId && (
                    <button type="button" className="btn-action btn-delete" onClick={() => retirar(d)}>
                      <i className="ti ti-trash" aria-hidden="true" /> Retirar publicación
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {datos && datos.paginas > 1 && (
        <div className="paginacion-admin">
          <button type="button" disabled={datos.pagina <= 1} onClick={() => setPagina(datos.pagina - 1)}>
            Anterior
          </button>
          <span>
            Página {datos.pagina} de {datos.paginas}
          </span>
          <button type="button" disabled={datos.pagina >= datos.paginas} onClick={() => setPagina(datos.pagina + 1)}>
            Siguiente
          </button>
        </div>
      )}
    </section>
  );
}
