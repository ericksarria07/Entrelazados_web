// /dashboard: panel de control (antes dashboard.html, ROADMAP 2.5)
import type { Metadata } from "next";
import Buscador from "@/componentes/sitio/Buscador";
import Cabecera from "@/componentes/sitio/Cabecera";
import Kan from "@/componentes/sitio/Kan";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import panel from "@/app/estilos/panel.module.css";
import Dashboard from "./_componentes/Dashboard";
import BarraSecciones from "@/componentes/sitio/BarraSecciones";

export const metadata: Metadata = { title: "Dashboard" };

export default function PaginaDashboard() {
  return (
    <div className={`${comun.pagina} ${panel.pagina}`}>
      <Cabecera>
        <Buscador />
      </Cabecera>

      <BarraSecciones />

      <Dashboard />

      <PiePagina />
      <Kan contexto="dashboard" />
    </div>
  );
}
