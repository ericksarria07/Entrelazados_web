"use client";
// "Tu cuenta y tus datos": el aviso por correo de mensajes sin leer (AvisosCorreo.tsx), cambiar la contraseña (CambiarClave.tsx),
// la verificación en dos pasos (DosPasos.tsx), descargar todo lo que el sitio guarda de mí y eliminar mi cuenta.
// Eliminar se abre ahí mismo, dice qué se borra y qué se conserva, y pide la contraseña.
import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { avisar, avisarAlLlegar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { cerrarSesion } from "@/lib/cliente/sesion";
import AvisosCorreo from "./AvisosCorreo";
import CambiarClave from "./CambiarClave";
import DosPasos, { type EstadoDosPasos } from "./DosPasos";

const SIN_CONEXION = "No se pudo conectar al servidor. Intentá de nuevo en unos minutos.";

export default function CuentaYDatos({
  puedeEliminar,
  avisosChat,
  avisosReposicion,
  dosPasos,
}: {
  puedeEliminar: boolean;
  avisosChat?: boolean;
  avisosReposicion?: boolean;
  dosPasos?: EstadoDosPasos;
}) {
  const [descargando, setDescargando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [contrasena, setContrasena] = useState("");
  const [eliminando, setEliminando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const botonAbrir = useRef<HTMLButtonElement>(null);

  async function descargar() {
    setDescargando(true);
    try {
      const res = await api("/api/cuenta/datos");
      if (!res.ok) return avisar(await mensajeDeError(res, "No se pudieron descargar tus datos."), true);
      const url = URL.createObjectURL(await res.blob());
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = "mis-datos-entrelazados.json";
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      avisar("Descargamos tus datos en un archivo.");
    } catch {
      avisar(SIN_CONEXION, true);
    } finally {
      setDescargando(false);
    }
  }

  function abrir() {
    flushSync(() => setAbierto(true));
    document.getElementById("titulo-eliminar")?.focus();
  }
  function cerrar() {
    flushSync(() => setAbierto(false));
    setContrasena("");
    mostrar({});
    botonAbrir.current?.focus();
  }

  async function eliminar(e: FormEvent) {
    e.preventDefault();
    if (mostrar({ "eliminar-contrasena": !contrasena && "Escribí tu contraseña." })) return;
    setEliminando(true);
    try {
      const res = await api("/api/cuenta", conJSON("DELETE", { contrasena }));
      if (res.ok) {
        await cerrarSesion();
        avisarAlLlegar("Tu cuenta se eliminó.");
        window.location.replace("/");
        return; // el botón sigue bloqueado hasta que cambie la página
      }
      const d = (await res.json().catch(() => ({}))) as { message?: string; campo?: string };
      mostrar({ [d.campo ? "eliminar-contrasena" : "general"]: d.message || "No se pudo eliminar la cuenta." });
    } catch {
      mostrar({ general: SIN_CONEXION });
    }
    setEliminando(false);
  }

  return (
    <section className="cuenta-datos" aria-labelledby="titulo-cuenta-datos">
      <h2 className="section-header" id="titulo-cuenta-datos">
        <i className="ti ti-lock" aria-hidden="true" /> Tu cuenta y tus datos
      </h2>
      <p>
        Podés descargar una copia de todo lo que guardamos de vos. En la <Link href="/privacidad">política de privacidad</Link> explicamos para qué lo
        usamos.
      </p>
      {avisosChat !== undefined && <AvisosCorreo inicial={avisosChat} />}
      {avisosReposicion !== undefined && <AvisosCorreo inicial={avisosReposicion} tipo="reposicion" />}
      <div className="cuenta-botones">
        <CambiarClave />
      </div>
      {dosPasos && <DosPasos inicial={dosPasos} />}
      <div className="cuenta-botones">
        <button type="button" className="btn-perfil btn-secundario" id="btn-descargar-datos" onClick={descargar} disabled={descargando}>
          <i className="ti ti-download" aria-hidden="true" /> {descargando ? "Preparando…" : "Descargar mis datos"}
        </button>
        {puedeEliminar && !abierto && (
          <button type="button" className="btn-perfil btn-secundario btn-peligro" id="btn-eliminar-cuenta" ref={botonAbrir} onClick={abrir}>
            <i className="ti ti-trash" aria-hidden="true" /> Eliminar mi cuenta
          </button>
        )}
      </div>

      {abierto && (
        <form className="eliminar-cuenta" id="form-eliminar-cuenta" onSubmit={eliminar} noValidate>
          <h3 id="titulo-eliminar" tabIndex={-1}>
            ¿Eliminar tu cuenta?
          </h3>
          <p>No se puede deshacer. Si querés una copia de tus datos, descargala antes.</p>
          <ul>
            <li>
              <strong>Se borra:</strong> tu nombre, correo, teléfono, ubicación y datos del negocio, tus publicaciones con sus fotos, tus favoritos y tus alertas.
            </li>
            <li>
              <strong>Se conserva sin tu nombre:</strong> los tratos, mensajes, calificaciones y pujas que también son de otras personas. Verán «Cuenta
              eliminada». El texto de tus mensajes y comentarios no cambia.
            </li>
          </ul>
          <label className="campo-perfil" htmlFor="eliminar-contrasena">
            <span className="info-label">Escribí tu contraseña para confirmar</span>
            <input
              id="eliminar-contrasena"
              type="password"
              autoComplete="current-password"
              value={contrasena}
              onChange={(e) => {
                setContrasena(e.target.value);
                limpiar("eliminar-contrasena");
              }}
              required
              {...atributos("eliminar-contrasena")}
            />
          </label>
          <ErrorCampo id="eliminar-contrasena" errores={errores} />
          <ErrorCampo id="general" errores={errores} />
          <div className="cuenta-botones">
            <button type="button" className="btn-perfil btn-secundario" onClick={cerrar} disabled={eliminando}>
              Cancelar
            </button>
            <button type="submit" className="btn-perfil btn-peligro" disabled={eliminando}>
              {eliminando ? "Eliminando…" : "Eliminar mi cuenta"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
