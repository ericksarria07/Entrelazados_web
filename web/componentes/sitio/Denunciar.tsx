// Botón «Denunciar» y su ventana: motivo, detalle y, en una conversación, el aviso de que
// los últimos mensajes se comparten con quienes administran. Lo denunciado lo copia el
// servidor; aquí solo se manda qué es (lib/denuncias.ts).
"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { LARGO_DETALLE, MENSAJES_DENUNCIADOS, MOTIVOS, type Motivo } from "@/lib/denuncias-reglas";

export type QueDenunciar =
  | { tipo: "Publicacion"; ofertaId: number; titulo: string }
  | { tipo: "Persona" | "Conversacion"; usuarioId: number; nombre: string };

const TITULOS = {
  Publicacion: (q: QueDenunciar) => `Denunciar «${"titulo" in q ? q.titulo : ""}»`,
  Persona: (q: QueDenunciar) => `Denunciar a ${"nombre" in q ? q.nombre : ""}`,
  Conversacion: (q: QueDenunciar) => `Denunciar la conversación con ${"nombre" in q ? q.nombre : ""}`,
};

function Ventana({ que, alCerrar }: { que: QueDenunciar; alCerrar: () => void }) {
  const caja = useRef<HTMLDialogElement>(null);
  const [motivo, setMotivo] = useState<Motivo | "">("");
  const [detalle, setDetalle] = useState("");
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();

  useEffect(() => {
    const d = caja.current;
    if (d && !d.open) d.showModal();
  }, []);

  function cerrar() {
    caja.current?.close(); // antes de quitarla: el foco vuelve al botón
    alCerrar();
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (
      mostrar({
        denunciaMotivo: !motivo && "Elige un motivo.",
        denunciaDetalle: motivo === "Otro" && !detalle.trim() && "Cuéntanos qué pasó.",
      })
    )
      return;
    setEnviando(true);
    try {
      const res = await api("/api/denuncias", conJSON("POST", { ...que, motivo, detalle: detalle.trim() }));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      if (!res.ok) return void mostrar({ general: r.message || "No se pudo enviar la denuncia." });
      cerrar();
      avisar(r.message || "Recibimos tu denuncia.");
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Inténtalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <dialog
      ref={caja}
      className="ventana-aviso ventana-denuncia"
      aria-labelledby="denuncia-titulo"
      aria-describedby="denuncia-texto"
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
    >
      <form onSubmit={enviar} noValidate>
        <h2 id="denuncia-titulo">{TITULOS[que.tipo](que)}</h2>
        <p id="denuncia-texto">
          {que.tipo === "Conversacion"
            ? `Quienes administran EntreLazados leerán los últimos ${MENSAJES_DENUNCIADOS} mensajes de esta conversación, tuyos y suyos. `
            : ""}
          La otra persona no sabrá que la denunciaste.
        </p>
        <fieldset className="ventana-campo ventana-motivos" {...(errores.denunciaMotivo ? { "aria-describedby": "denunciaMotivo-error" } : {})}>
          <legend>Motivo</legend>
          {(Object.keys(MOTIVOS) as Motivo[]).map((m, i) => (
            <label key={m}>
              <input
                type="radio"
                name="motivo"
                id={i === 0 ? "denunciaMotivo" : undefined}
                value={m}
                checked={motivo === m}
                onChange={() => {
                  setMotivo(m);
                  limpiar("denunciaMotivo");
                }}
              />{" "}
              {MOTIVOS[m]}
            </label>
          ))}
          <ErrorCampo id="denunciaMotivo" errores={errores} />
        </fieldset>
        <div className="ventana-campo">
          <label htmlFor="denunciaDetalle">{motivo === "Otro" ? "¿Qué pasó?" : "¿Qué pasó? (opcional)"}</label>
          <textarea
            id="denunciaDetalle"
            rows={3}
            maxLength={LARGO_DETALLE}
            value={detalle}
            {...atributos("denunciaDetalle")}
            onChange={(e) => {
              setDetalle(e.target.value);
              limpiar("denunciaDetalle");
            }}
          />
          <ErrorCampo id="denunciaDetalle" errores={errores} />
        </div>
        <ErrorCampo id="general" errores={errores} />
        <div className="ventana-botones">
          <button type="button" onClick={cerrar}>
            Cancelar
          </button>
          <button type="submit" className="principal" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar denuncia"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function Denunciar({ que, className = "btn-sm", texto = "Denunciar" }: { que: QueDenunciar; className?: string; texto?: string }) {
  const [abierta, setAbierta] = useState(false);
  const etiqueta = TITULOS[que.tipo](que);
  return (
    <>
      <button type="button" className={className} data-denunciar={que.tipo} aria-label={texto === "" ? etiqueta : undefined} title={etiqueta} onClick={() => setAbierta(true)}>
        <i className="ti ti-flag" aria-hidden="true" />
        {texto && ` ${texto}`}
      </button>
      {abierta && <Ventana que={que} alCerrar={() => setAbierta(false)} />}
    </>
  );
}
