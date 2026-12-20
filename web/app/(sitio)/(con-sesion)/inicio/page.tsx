// /inicio: página de inicio con sesión (antes index.html, ROADMAP 2.3)
import type { Metadata } from "next";
import Kan from "@/componentes/sitio/Kan";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import { datosDeSesionDesdeCookies } from "@/lib/sesion";
import ContenidoCuero from "../../_componentes/ContenidoCuero";
import CabeceraInicio from "./_componentes/CabeceraInicio";
import PrimerosPasos from "./_componentes/PrimerosPasos";
import portada from "@/app/(sitio)/portada.module.css";
import estilos from "./inicio.module.css";
import BarraSecciones from "@/componentes/sitio/BarraSecciones";

export const metadata: Metadata = { title: "Tu Mercado de Materia Prima para Cuero" };

export default async function PaginaInicio() {
  const usuario = await datosDeSesionDesdeCookies();

  return (
    <div className={`${comun.pagina} ${portada.pagina} ${estilos.pagina}`}>
      <CabeceraInicio />

      <BarraSecciones />

      <PrimerosPasos usuario={usuario} />

      <ContenidoCuero usuario={usuario} enInicio />

      <PiePagina />
      <Kan contexto="inicio" />
    </div>
  );
}
