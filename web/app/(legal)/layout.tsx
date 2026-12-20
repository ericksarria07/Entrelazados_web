// Páginas legales (/terminos y /privacidad): se leen sin iniciar sesión y salen ya armadas del
// build. Al cambiar un texto, cambia también VERSION_LEGAL (lib/legal.ts).
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import PiePagina from "@/componentes/sitio/PiePagina";
import { VERSION_LEGAL } from "@/lib/legal";
import estilos from "./legal.module.css";

const fecha = new Intl.DateTimeFormat("es-NI", { dateStyle: "long", timeZone: "UTC" }).format(new Date(VERSION_LEGAL));

export default function LayoutLegal({ children }: LayoutProps<"/">) {
  return (
    <div className={estilos.pagina}>
      <CabeceraCuenta />
      <main id="contenido-principal" tabIndex={-1}>
        <article className="texto-legal">
          {children}
          <p className="version-legal">Versión del {fecha}.</p>
        </article>
      </main>
      <PiePagina
        enlaces={[
          ["/", "Portada"],
          ["/mercado", "Mercado"],
          ["/unirse", "Crear cuenta"],
          ["/login", "Iniciar sesión"],
        ]}
      />
    </div>
  );
}
