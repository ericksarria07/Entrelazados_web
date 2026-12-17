// Pie de página de las páginas del sitio, con sus propios estilos (PiePagina.module.css)
import Link from "next/link";
import ImagenFija from "@/componentes/ImagenFija";
import { VOLCAN } from "@/componentes/imagenes-fijas";
import estilos from "./PiePagina.module.css";

const TODOS: [string, string][] = [
  ["/inicio", "Inicio"],
  ["/mercado", "Mercado"],
  ["/chat", "Chat"],
  ["/dashboard", "Dashboard"],
  ["/perfil", "Mi Perfil"],
];

export default function PiePagina({ enlaces = TODOS }: { enlaces?: [string, string][] }) {
  return (
    <footer className={estilos.pie}>
      <div className="footer-container">
        <div className="footer-brand">
          NICA<span>RAGUA</span>
        </div>

        <div className="footer-center">
          <p>EntreLazados © 2026 - Plataforma de Comercio de Materia Prima y Calzado</p>
          <p style={{ marginTop: 8 }}>
            {enlaces.map(([href, texto], i) => (
              <span key={href}>
                {i > 0 && " | "}
                <Link href={href}>{texto}</Link>
              </span>
            ))}
          </p>
          <p style={{ marginTop: 8 }}>
            <Link href="/ayuda">Ayuda</Link> | <Link href="/terminos">Términos</Link> | <Link href="/privacidad">Privacidad</Link>
          </p>
        </div>

        <div className="footer-volcano">
          <ImagenFija src={VOLCAN} alt="Volcán Nicaragua" width={140} height={70} />
        </div>
      </div>
    </footer>
  );
}
