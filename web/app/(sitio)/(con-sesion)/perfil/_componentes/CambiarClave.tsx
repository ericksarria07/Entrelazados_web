"use client";
// "Cambiar contraseña" en Mi perfil: se abre ahí mismo y pide la actual y la nueva dos veces.
// Al cambiarla se cierran las demás sesiones; esta sigue abierta.
import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";

const MINIMO = 8;

export default function CambiarClave() {
  const [abierto, setAbierto] = useState(false);
  const [datos, setDatos] = useState({ actual: "", nueva: "", repetir: "" });
  const [guardando, setGuardando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const botonAbrir = useRef<HTMLButtonElement>(null);

  function abrir() {
    flushSync(() => setAbierto(true));
    document.getElementById("clave-actual")?.focus();
  }
  function cerrar() {
    flushSync(() => setAbierto(false));
    setDatos({ actual: "", nueva: "", repetir: "" });
    mostrar({});
    botonAbrir.current?.focus();
  }
  const cambiar = (campo: keyof typeof datos) => (e: { target: { value: string } }) => {
    setDatos((d) => ({ ...d, [campo]: e.target.value }));
    limpiar(`clave-${campo}`);
  };

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (
      mostrar({
        "clave-actual": !datos.actual && "Escribe tu contraseña actual.",
        "clave-nueva": datos.nueva.length < MINIMO && `La contraseña nueva debe tener al menos ${MINIMO} caracteres.`,
        "clave-repetir": datos.nueva !== datos.repetir && "Las dos contraseñas nuevas no coinciden.",
      })
    )
      return;
    setGuardando(true);
    try {
      const res = await api("/api/cuenta/contrasena", conJSON("PUT", { actual: datos.actual, nueva: datos.nueva }));
      const d = (await res.json().catch(() => ({}))) as { message?: string; campo?: string; sesion?: { inicio: number; vence: number } };
      if (res.ok) {
        try {
          localStorage.setItem("sesionInicio", String(d.sesion?.inicio ?? ""));
          localStorage.setItem("sesionVence", String(d.sesion?.vence ?? ""));
        } catch {
          /* almacenamiento bloqueado: la cookie igual sirve */
        }
        cerrar();
        avisar(d.message || "Cambiaste tu contraseña.");
        return;
      }
      mostrar({ [d.campo ? `clave-${d.campo}` : "general"]: d.message || "No se pudo cambiar la contraseña." });
    } catch {
      mostrar({ general: "No se pudo conectar al servidor. Intenta de nuevo en unos minutos." });
    } finally {
      setGuardando(false);
    }
  }

  const campo = (id: keyof typeof datos, etiqueta: string, autoComplete: string, ayuda?: string) => (
    <>
      <label className="campo-perfil" htmlFor={`clave-${id}`}>
        <span className="info-label">{etiqueta}</span>
        <input
          id={`clave-${id}`}
          type="password"
          autoComplete={autoComplete}
          value={datos[id]}
          onChange={cambiar(id)}
          required
          {...atributos(`clave-${id}`)}
          {...(ayuda && !errores[`clave-${id}`] ? { "aria-describedby": `clave-${id}-ayuda` } : {})}
        />
      </label>
      {ayuda && (
        <p className="ayuda-clave" id={`clave-${id}-ayuda`}>
          {ayuda}
        </p>
      )}
      <ErrorCampo id={`clave-${id}`} errores={errores} />
    </>
  );

  if (!abierto)
    return (
      <button type="button" className="btn-perfil btn-secundario" id="btn-cambiar-clave" ref={botonAbrir} onClick={abrir}>
        <i className="ti ti-key" aria-hidden="true" /> Cambiar contraseña
      </button>
    );
  return (
    <form className="cambiar-clave" id="form-cambiar-clave" onSubmit={guardar} noValidate aria-labelledby="titulo-cambiar-clave">
      <h3 id="titulo-cambiar-clave">Cambiar contraseña</h3>
      <p>Al cambiarla cerramos tus sesiones en otros dispositivos. En este sigues dentro.</p>
      {campo("actual", "Contraseña actual", "current-password")}
      {campo("nueva", "Contraseña nueva", "new-password", `Al menos ${MINIMO} caracteres.`)}
      {campo("repetir", "Repite la contraseña nueva", "new-password")}
      <ErrorCampo id="general" errores={errores} />
      <div className="cuenta-botones">
        <button type="button" className="btn-perfil btn-secundario" onClick={cerrar} disabled={guardando}>
          Cancelar
        </button>
        <button type="submit" className="btn-perfil" disabled={guardando}>
          {guardando ? "Guardando…" : "Guardar contraseña"}
        </button>
      </div>
    </form>
  );
}
