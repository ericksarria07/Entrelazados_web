/* eslint-disable @next/next/no-img-element -- fotos de Unsplash y archivos de public/, igual que antes */
// /inicio: página de inicio con sesión (antes index.html, ROADMAP 2.3)
import type { Metadata } from "next";
import Link from "next/link";
import { fotoUnsplash } from "@/lib/unsplash";
import EnlaceAdmin from "@/componentes/sitio/EnlaceAdmin";
import GlobitoChat from "@/componentes/sitio/GlobitoChat";
import Kan from "@/componentes/sitio/Kan";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import { datosDeSesionDesdeCookies } from "@/lib/sesion";
import ContenidoPortada, { FOTO_BIENVENIDA } from "../../_componentes/ContenidoPortada";
import CabeceraInicio from "./_componentes/CabeceraInicio";
import portada from "@/app/(sitio)/portada.module.css";
import estilos from "./inicio.module.css";

export const metadata: Metadata = { title: "Tu Mercado de Materia Prima para Cuero" };

export default async function PaginaInicio() {
  const usuario = await datosDeSesionDesdeCookies();

  return (
    <div className={`${comun.pagina} ${portada.pagina} ${estilos.pagina}`}>
      <CabeceraInicio />

      <nav className="sub-bar" aria-label="Secciones">
        <Link href="/mercado" className="active">
          <i className="ti ti-building-store" aria-hidden="true" /> Mercado
        </Link>
        <Link href="/chat">
          <i className="ti ti-message-circle" aria-hidden="true" /> Chats
          <GlobitoChat />
        </Link>
        <Link href="/dashboard">
          <i className="ti ti-chart-bar" aria-hidden="true" /> Dashboard
        </Link>
        <EnlaceAdmin />
      </nav>

      <section className="hero-banner">
        <h1 className="hero-title">Insumos y Materia Prima para Artesanos del Calzado</h1>
      </section>

      <ContenidoPortada
        conCategorias
        bienvenida={
          <>
            <h2 id="card-welcome-title">¡Hola de nuevo, {usuario?.nombre || "Usuario"}!</h2>
            <img {...fotoUnsplash(FOTO_BIENVENIDA, 340)} decoding="async" className="amazon-card-img" alt="Zapatos de Cuero" />
            <div id="card-actions">
              <Link href="/mercado" className="btn-nav-login" style={{ textAlign: "center", display: "block", marginBottom: 10 }}>
                Explorar Mercado de Materiales
              </Link>
              <Link href="/perfil" className="amazon-card-link">
                Ver mi Perfil de Negocio →
              </Link>
            </div>
          </>
        }
      />

      <PiePagina />
      <Kan contexto="inicio" />
    </div>
  );
}
