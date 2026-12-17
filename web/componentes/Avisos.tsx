// Pinta los avisos y las ventanas de lib/cliente/avisos.ts. Va una sola vez, en app/layout.tsx.
// Las ventanas usan <dialog>: el navegador deja el foco adentro, cierra con Escape y, al
// cerrarla, devuelve el foco al botón que la abrió.
"use client";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import {
  type Aviso,
  duracionAviso,
  leerEstado,
  leerEstadoServidor,
  mostrarPendiente,
  quitarAviso,
  type Respuesta,
  suscribir,
  type Ventana,
} from "@/lib/cliente/avisos";

function Mensaje({ aviso }: { aviso: Aviso }) {
  const [quieto, setQuieto] = useState(false); // con el ratón o el foco encima no se va
  useEffect(() => {
    if (quieto) return;
    const t = setTimeout(() => quitarAviso(aviso.id), duracionAviso(aviso));
    return () => clearTimeout(t);
  }, [aviso, quieto]);
  return (
    <div
      className={`aviso${aviso.error ? " error" : ""}`}
      onMouseEnter={() => setQuieto(true)}
      onMouseLeave={() => setQuieto(false)}
      onFocus={() => setQuieto(true)}
      onBlur={() => setQuieto(false)}
    >
      <i className={`ti ${aviso.error ? "ti-alert-circle" : "ti-circle-check"}`} aria-hidden="true" />
      <span>{aviso.texto}</span>
      <button type="button" onClick={() => quitarAviso(aviso.id)} aria-label="Cerrar el aviso">
        <i className="ti ti-x" aria-hidden="true" />
      </button>
    </div>
  );
}

function VentanaAviso({ v }: { v: Ventana }) {
  const caja = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState(v.campo?.valor ?? "");
  const [estrellas, setEstrellas] = useState(0);
  const [opcion, setOpcion] = useState(v.lista?.valor ?? v.lista?.opciones[0]?.valor ?? "");
  const [falta, setFalta] = useState(false);
  const [corto, setCorto] = useState(false);

  useEffect(() => {
    const d = caja.current;
    if (d && !d.open) d.showModal();
  }, []);

  function cerrar(r: Respuesta | null) {
    caja.current?.close(); // antes de quitarla: así el foco vuelve a su lugar
    v.responder(r);
  }
  function aceptar(e: FormEvent) {
    e.preventDefault();
    if (v.estrellas && !estrellas) {
      setFalta(true);
      caja.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      return;
    }
    const minimo = v.campo?.minimo ?? 0;
    if (texto.trim().length < minimo) {
      setCorto(true);
      caja.current?.querySelector<HTMLElement>("#ventana-campo")?.focus();
      return;
    }
    cerrar({ texto, estrellas, opcion });
  }

  const campo = v.campo && {
    id: "ventana-campo",
    value: texto,
    maxLength: v.campo.largo,
    readOnly: v.campo.soloLectura,
    "aria-invalid": corto || undefined,
    "aria-describedby": corto ? "ventana-campo-error" : undefined,
    onChange: (e: { target: { value: string } }) => {
      setTexto(e.target.value);
      setCorto(false);
    },
  };
  return (
    <dialog
      ref={caja}
      className="ventana-aviso"
      aria-labelledby="ventana-titulo"
      aria-describedby={v.texto ? "ventana-texto" : undefined}
      onCancel={(e) => {
        e.preventDefault();
        cerrar(null);
      }}
    >
      <form onSubmit={aceptar} noValidate>
        <h2 id="ventana-titulo">{v.titulo}</h2>
        {v.texto && <p id="ventana-texto">{v.texto}</p>}
        {v.estrellas && (
          <fieldset className="ventana-estrellas" aria-describedby={falta ? "ventana-falta" : undefined}>
            <legend>Estrellas</legend>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={n <= estrellas ? "activa" : ""}>
                <input
                  type="radio"
                  name="estrellas"
                  value={n}
                  checked={estrellas === n}
                  onChange={() => {
                    setEstrellas(n);
                    setFalta(false);
                  }}
                />
                <span className="solo-lector">{n === 1 ? "1 estrella" : `${n} estrellas`}</span>
                <span aria-hidden="true">{n <= estrellas ? "★" : "☆"}</span>
              </label>
            ))}
            {falta && (
              <p id="ventana-falta" className="error-campo" role="alert">
                Elegí de 1 a 5 estrellas.
              </p>
            )}
          </fieldset>
        )}
        {v.campo && (
          <div className="ventana-campo">
            <label htmlFor="ventana-campo">{v.campo.etiqueta}</label>
            {v.campo.unaLinea ? (
              <input type="text" autoComplete="off" onFocus={(e) => e.target.select()} {...campo} />
            ) : (
              <textarea rows={3} {...campo} />
            )}
            {corto && (
              <p id="ventana-campo-error" className="error-campo" role="alert">
                Escribí al menos {v.campo.minimo} caracteres.
              </p>
            )}
          </div>
        )}
        {v.lista && (
          <div className="ventana-campo">
            <label htmlFor="ventana-lista">{v.lista.etiqueta}</label>
            <select id="ventana-lista" value={opcion} onChange={(e) => setOpcion(e.target.value)}>
              {v.lista.opciones.map((o) => (
                <option key={o.valor} value={o.valor}>
                  {o.texto}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="ventana-botones">
          {v.cancelar && (
            <button type="button" onClick={() => cerrar(null)}>
              {v.cancelar}
            </button>
          )}
          <button type="submit" className={v.peligro ? "peligro" : "principal"}>
            {v.aceptar}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function Avisos() {
  const { avisos, ventanas, sello } = useSyncExternalStore(suscribir, leerEstado, leerEstadoServidor);
  useEffect(mostrarPendiente, []);
  const ventana = ventanas[0];
  return (
    <>
      {/* Las dos zonas existen siempre: los lectores de pantalla anuncian lo que entra en ellas */}
      <div className="avisos" id="avisos">
        <div role="status">{avisos.filter((a) => !a.error).map((a) => <Mensaje key={a.id} aviso={a} />)}</div>
        <div role="alert">{avisos.filter((a) => a.error).map((a) => <Mensaje key={a.id} aviso={a} />)}</div>
      </div>
      {ventana && <VentanaAviso key={ventana.id} v={ventana} />}
      {/* Sello de tinta: solo se ve; el texto lo anuncia el aviso de al lado */}
      {sello && (
        <div key={sello.id} className="sello-cuero" aria-hidden="true">
          <span>{sello.texto}</span>
        </div>
      )}
    </>
  );
}
