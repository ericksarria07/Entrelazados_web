// /reportes: reportes con gráficas, PDF y Excel (antes reportes.html, ROADMAP 2.4)
import type { Metadata } from "next";
import Buscador from "@/componentes/sitio/Buscador";
import Cabecera from "@/componentes/sitio/Cabecera";
import Kan from "@/componentes/sitio/Kan";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import panel from "@/app/estilos/panel.module.css";
import Reportes from "./_componentes/Reportes";
import estilos from "./reportes.module.css";
import BarraSecciones from "@/componentes/sitio/BarraSecciones";

export const metadata: Metadata = { title: "Reportes" };

export default function PaginaReportes() {
  return (
    <div className={`${comun.pagina} ${panel.pagina} ${estilos.pagina}`}>
      <Cabecera>
        <Buscador />
      </Cabecera>

      <BarraSecciones />

      <Reportes />

      <PiePagina
        enlaces={[
          ["/inicio", "Inicio"],
          ["/mercado", "Mercado"],
          ["/chat", "Chat"],
          ["/dashboard", "Dashboard"],
          ["/reportes", "Reportes"],
        ]}
      />
      <Kan contexto="dashboard" />
    </div>
  );
}
