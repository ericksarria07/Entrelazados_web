"use client";
// Vista previa del perfil al costado del formulario del registro: se llena
// mientras se escribe, para que se vea cómo te encuentran en el mercado. Todo lo que muestra ya
// está en los campos; en el orden de lectura va después del formulario.
import type { Campos, Rol } from "./FormularioRegistro";
import { PERFILES } from "./perfiles";
import estilos from "../registro.module.css";

function iniciales(nombre: string) {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return (partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? "") || "?";
}

export default function VistaPrevia({ rol, campos, className = "" }: { rol: Rol; campos: Campos; className?: string }) {
  const perfil = PERFILES.find((p) => p.rol === rol)!;
  const nombre = campos.nombreNegocio.trim();
  const secundario = (rol === "Proveedor" ? campos.nombreComercial : campos.nombreMarca).trim();
  const detalle = (rol === "Proveedor" ? campos.tipoMateriaPrimaPrincipal : campos.especialidadCalzado).trim();
  return (
    <aside className={`${estilos.vistaPrevia} ${className}`.trim()} aria-label="Así te van a ver en el mercado">
      <p className={estilos.vistaTitulo}>Así te van a ver</p>
      <div className={estilos.vistaTarjeta}>
        <span className={estilos.vistaAvatar} aria-hidden="true">
          {iniciales(nombre).toUpperCase()}
        </span>
        <strong className={nombre ? undefined : estilos.vistaVacio}>{nombre || "Tu nombre o tu taller"}</strong>
        {secundario && <span className={estilos.vistaSecundario}>{secundario}</span>}
        <span className={estilos.vistaRol}>
          <i className={`ti ${perfil.icono}`} aria-hidden="true" /> {rol}
        </span>
        <span className={estilos.vistaDato}>
          <i className="ti ti-map-pin" aria-hidden="true" /> {campos.deptoId || <span className={estilos.vistaVacio}>Tu departamento</span>}
        </span>
        {detalle && (
          <span className={estilos.vistaDato}>
            <i className={`ti ${rol === "Proveedor" ? "ti-packages" : "ti-shoe"}`} aria-hidden="true" /> {detalle}
          </span>
        )}
        <span className={estilos.vistaEstrellas} aria-hidden="true">
          <i className="ti ti-star" />
          <i className="ti ti-star" />
          <i className="ti ti-star" />
          <i className="ti ti-star" />
          <i className="ti ti-star" />
        </span>
        <span className={estilos.vistaNota}>Las estrellas llegan con tus primeros tratos.</span>
      </div>
    </aside>
  );
}
