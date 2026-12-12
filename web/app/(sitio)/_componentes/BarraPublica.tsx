// Barra de secciones de las páginas que se ven con o sin sesión (perfil público y publicación)
import Link from "next/link";
import GlobitoChat from "@/componentes/sitio/GlobitoChat";

export default function BarraPublica({ conSesion }: { conSesion: boolean }) {
  return (
    <nav className="sub-bar" aria-label="Secciones">
      <Link href={conSesion ? "/inicio" : "/"}>
        <i className="ti ti-home" aria-hidden="true" /> Inicio
      </Link>
      <Link href="/mercado">
        <i className="ti ti-building-store" aria-hidden="true" /> Mercado
      </Link>
      {conSesion && (
        <>
          <Link href="/chat">
            <i className="ti ti-message-circle" aria-hidden="true" /> Chats
            <GlobitoChat />
          </Link>
          <Link href="/dashboard">
            <i className="ti ti-chart-bar" aria-hidden="true" /> Dashboard
          </Link>
        </>
      )}
    </nav>
  );
}
