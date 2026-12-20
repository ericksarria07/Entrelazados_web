// /chat: mensajes directos y Kan (antes chat.html, ROADMAP 2.6). /chat?contacto=ID abre esa conversación.
import type { Metadata } from "next";
import { Suspense } from "react";
import Buscador from "@/componentes/sitio/Buscador";
import Cabecera from "@/componentes/sitio/Cabecera";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import { fotosChatDisponibles } from "@/lib/fotos-chat";
import Chat from "./_componentes/Chat";
import estilos from "./chat.module.css";
import BarraSecciones from "@/componentes/sitio/BarraSecciones";

export const metadata: Metadata = { title: "Chat" };

export default function PaginaChat() {
  return (
    <div className={`${comun.pagina} ${estilos.pagina}`}>
      <Cabecera>
        <Buscador />
      </Cabecera>

      <BarraSecciones />

      <span id="contenido-principal" tabIndex={-1} />
      {/* useSearchParams (?contacto=) va dentro de <Suspense> */}
      <Suspense>
        <Chat fotos={fotosChatDisponibles()} />
      </Suspense>

      <PiePagina
        enlaces={[
          ["/inicio", "Inicio"],
          ["/mercado", "Mercado"],
          ["/dashboard", "Dashboard"],
          ["/perfil", "Mi Perfil"],
        ]}
      />
    </div>
  );
}
