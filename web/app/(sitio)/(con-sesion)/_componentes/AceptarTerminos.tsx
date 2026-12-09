"use client";
// Lo que sale en lugar de cualquier página con sesión mientras la cuenta no haya aceptado la versión
// vigente de los términos (VERSION_LEGAL). La dirección no cambia: al aceptar se recarga y aparece la
// página que la persona quería abrir. Quien no acepta puede llevarse sus datos, eliminar la cuenta o salir.
import Link from "next/link";
import { type FormEvent, useState } from "react";
import comun from "@/app/estilos/comun.module.css";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import PiePagina from "@/componentes/sitio/PiePagina";
import { api, conJSON, mensajeDeError } from "@/lib/cliente/api";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { cerrarSesion } from "@/lib/cliente/sesion";
import { VERSION_LEGAL } from "@/lib/legal";
import CuentaYDatos from "../perfil/_componentes/CuentaYDatos";
import perfil from "../perfil/perfil.module.css";
import estilos from "./aceptar.module.css";

export default function AceptarTerminos({ yaAcepto, esAdmin }: { yaAcepto: boolean; esAdmin: boolean }) {
  const [acepta, setAcepta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (mostrar({ acepta: !acepta && "Marca la casilla para continuar." })) return;
    setEnviando(true);
    try {
      const res = await api("/api/cuenta/terminos", conJSON("POST", { version: VERSION_LEGAL }));
      if (res.ok) return window.location.reload(); // el botón sigue bloqueado hasta que cambie la página
      mostrar({ general: await mensajeDeError(res, "No se pudo guardar tu aceptación.") });
    } catch {
      mostrar({ general: "No se pudo conectar al servidor. Intenta de nuevo en unos minutos." });
    }
    setEnviando(false);
  }

  async function salir() {
    await cerrarSesion();
    window.location.replace(new URL("/login", window.location.origin).href);
  }

  return (
    <div className={`${comun.pagina} ${perfil.pagina} ${estilos.aceptar}`}>
      <CabeceraCuenta />
      <main className="profile-container" id="contenido-principal" tabIndex={-1}>
        <div className="profile-card">
          <div className="profile-body">
            <h1>{yaAcepto ? "Cambiamos los términos" : "Antes de seguir, acepta los términos"}</h1>
            <p>
              {yaAcepto
                ? "Hay una versión nueva de las reglas del sitio y de la política de privacidad. Léelas y acéptalas para seguir usando tu cuenta."
                : "EntreLazados ahora tiene términos y condiciones y una política de privacidad. Tu cuenta es anterior, así que te pedimos leerlos y aceptarlos una vez."}
            </p>
            <form id="form-aceptar-terminos" onSubmit={enviar} noValidate>
              <label htmlFor="acepta">
                <input
                  type="checkbox"
                  id="acepta"
                  checked={acepta}
                  onChange={(e) => {
                    setAcepta(e.target.checked);
                    limpiar("acepta");
                  }}
                  required
                  {...atributos("acepta")}
                />
                <span>
                  Acepto los{" "}
                  <Link href="/terminos" target="_blank">
                    términos y condiciones
                  </Link>{" "}
                  y que mis datos se usen como explica la{" "}
                  <Link href="/privacidad" target="_blank">
                    política de privacidad
                  </Link>{" "}
                  (se abren en otra pestaña).
                </span>
              </label>
              <ErrorCampo id="acepta" errores={errores} />
              <ErrorCampo id="general" errores={errores} />
              <div className="cuenta-botones">
                <button type="submit" className="btn-perfil" disabled={enviando}>
                  {enviando ? "Guardando…" : "Aceptar y continuar"}
                </button>
                <button type="button" className="btn-perfil btn-secundario" id="btn-salir" onClick={salir}>
                  Cerrar sesión
                </button>
              </div>
            </form>
            <p className="si-no-acepta">
              {esAdmin
                ? "Si no quieres aceptar, puedes cerrar sesión."
                : "Si no quieres aceptar, puedes cerrar sesión o eliminar tu cuenta aquí abajo. Si tienes tratos a medias, escríbenos: el correo está en la política de privacidad."}
            </p>
            <CuentaYDatos puedeEliminar={!esAdmin} />
          </div>
        </div>
      </main>
      <PiePagina enlaces={[["/", "Portada"]]} />
    </div>
  );
}
