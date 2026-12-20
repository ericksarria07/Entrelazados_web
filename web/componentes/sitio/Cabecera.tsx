// ==========================================================================
// CABECERA DE LAS PÁGINAS CON SESIÓN (antes copiada en cada HTML)
// Logo, "Enviar a <departamento>", buscador (opcional) y menú del usuario con la
// campana. Sus estilos están en Cabecera.module.css (también los usa la portada).
// ==========================================================================
"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import MenuUsuario from "./MenuUsuario";
import { useUsuario } from "./ProveedorSitio";
import estilos from "./Cabecera.module.css";

export default function Cabecera({ children, ubicacion = true }: { children?: ReactNode; ubicacion?: boolean }) {
  const usuario = useUsuario();
  return (
    <header className={`amazon-header ${estilos.cabecera}`}>
      <Link href={usuario ? "/inicio" : "/"} className="logo">
        Entre<span>Lazados</span>
      </Link>

      {ubicacion && (
        <div className="header-location">
          <i className="ti ti-map-pin" style={{ fontSize: 18 }} aria-hidden="true" />
          <div>
            <span className="location-label">Enviar a</span>
            <strong id="user-location">{usuario?.departamento || "Nicaragua"}</strong>
          </div>
        </div>
      )}

      {children}

      <div className="nav-user">
        <MenuUsuario />
      </div>
    </header>
  );
}
