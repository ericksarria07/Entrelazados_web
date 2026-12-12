/* eslint-disable @next/next/no-img-element -- foto de Unsplash, igual que antes */
// "/": portada pública (antes preview.html, ROADMAP 2.3). Se arma en el servidor: carga
// rápido y los buscadores la leen. Con sesión saluda y lleva al panel.
import type { Metadata } from "next";
import Link from "next/link";
import Buscador from "@/componentes/sitio/Buscador";
import { OPEN_GRAPH_BASE } from "@/lib/metadatos";
import { fotoUnsplash } from "@/lib/unsplash";
import { datosDeSesionDesdeCookies } from "@/lib/sesion";
import BotonSalir from "./_componentes/BotonSalir";
import comun from "@/app/estilos/comun.module.css";
import estilos from "./portada.module.css";
import cabecera from "@/componentes/sitio/Cabecera.module.css";
import PiePagina from "@/componentes/sitio/PiePagina";
import ContenidoPortada, { FOTO_BIENVENIDA } from "./_componentes/ContenidoPortada";

const TITULO = "EntreLazados - Tu Mercado de Materia Prima para Cuero";
const DESCRIPCION =
  "Proveedores de cuero, herrajes, suelas y pegamentos, y emprendedores del calzado en Nicaragua: compara precios por cercanía, puja en subastas y negocia por chat.";

export const metadata: Metadata = {
  title: { absolute: TITULO },
  description: DESCRIPCION,
  alternates: { canonical: "/" },
  openGraph: { ...OPEN_GRAPH_BASE, title: TITULO, description: DESCRIPCION, url: "/" },
};

export default async function Portada() {
  const usuario = await datosDeSesionDesdeCookies();

  return (
    <div className={`${comun.pagina} ${estilos.pagina}`}>
      <header className={`amazon-header ${cabecera.cabecera}`}>
        <Link href="/" className="logo">
          Entre<span>Lazados</span>
        </Link>

        <div className="header-location">
          <i className="ti ti-map-pin" style={{ fontSize: 18 }} aria-hidden="true" />
          <div>
            Enviar a
            <strong>{usuario?.departamento || "Managua"}</strong>
          </div>
        </div>

        <Buscador />

        <div className="nav-user">
          <div id="authArea" style={{ display: "flex", gap: 10, alignItems: "center" }}>
            {usuario ? (
              <>
                <div className="auth-box">
                  <span>Hola, {usuario.nombre}</span>
                  <strong>Cuenta ({usuario.rol})</strong>
                </div>
                <BotonSalir />
              </>
            ) : (
              <>
                <Link href="/login" className="btn-nav-login">
                  Iniciar Sesión
                </Link>
                <Link href="/unirse" className="btn-nav-register">
                  Registrarse
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <nav className="sub-bar" aria-label="Secciones">
        <Link href="/mercado">Mercado Completo</Link>
        <Link href="/chat">Chat</Link>
        <Link href="/dashboard">Dashboard</Link>
      </nav>

      <section className="hero-banner">
        <h1 className="hero-title">Insumos y Materia Prima para Artesanos del Calzado</h1>
      </section>

      <ContenidoPortada
        bienvenida={
          usuario ? (
            <>
              <h2>¡Bienvenido de nuevo, {usuario.nombre}!</h2>
              <p className="texto-gris" style={{ fontSize: 13, marginBottom: 15 }}>
                Explora las cotizaciones recientes de tu cuenta de {usuario.rol}.
              </p>
              <Link
                href={usuario.esAdmin ? "/admin" : "/inicio"}
                className="btn-nav-login"
                style={{ textAlign: "center", display: "block", marginBottom: 10 }}
              >
                Ir a mi Panel de Control
              </Link>
              <Link href="/mercado" className="amazon-card-link">
                Ver productos en el Mercado
              </Link>
            </>
          ) : (
            <>
              <h2>Inicia sesión para ver tus cotizaciones</h2>
              <img
                {...fotoUnsplash(FOTO_BIENVENIDA, 340)}
                decoding="async"
                className="amazon-card-img"
                alt="Zapatos de Cuero"
              />
              <Link href="/login" className="btn-nav-login" style={{ textAlign: "center", display: "block", marginBottom: 10 }}>
                Iniciar Sesión de Forma Segura
              </Link>
              <Link href="/unirse" className="amazon-card-link">
                ¿Eres nuevo proveedor? Empieza aquí
              </Link>
            </>
          )
        }
      />

      <PiePagina
        enlaces={[
          ["/inicio", "Inicio"],
          ["/mercado", "Mercado"],
          ["/chat", "Chat"],
          ["/perfil", "Mi Perfil"],
        ]}
      />
    </div>
  );
}
