// /ayuda: preguntas frecuentes, pública y armada en el build. Las preguntas están en
// preguntas.ts; aquí va el armado. Usa el estilo de lectura de las páginas legales.
import Link from "next/link";
import type { Metadata } from "next";
import { Fragment } from "react";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import PiePagina from "@/componentes/sitio/PiePagina";
import KanVacio from "@/componentes/sitio/KanVacio";
import { CorreoContacto } from "@/app/(legal)/Responsable";
import { OPEN_GRAPH_BASE } from "@/lib/metadatos";
import legal from "@/app/(legal)/legal.module.css";
import estilos from "./ayuda.module.css";
import { GRUPOS } from "./preguntas";

const DESCRIPCION = "Preguntas frecuentes de EntreLazados: cómo comprar y vender cuero e insumos, subastas, pagos y entregas, verificación y tu cuenta.";

export const metadata: Metadata = {
  title: "Ayuda",
  description: DESCRIPCION,
  alternates: { canonical: "/ayuda" },
  openGraph: { ...OPEN_GRAPH_BASE, title: "Ayuda - EntreLazados", description: DESCRIPCION, url: "/ayuda" },
};

// **negrita** y *cursiva* en las respuestas (sin HTML: React escapa el resto)
function ConFormato({ texto }: { texto: string }) {
  return texto.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/).map((trozo, i) =>
    trozo.startsWith("**") ? (
      <strong key={i}>{trozo.slice(2, -2)}</strong>
    ) : trozo.startsWith("*") ? (
      <em key={i}>{trozo.slice(1, -1)}</em>
    ) : (
      <Fragment key={i}>{trozo}</Fragment>
    )
  );
}

export default function PaginaAyuda() {
  return (
    <div className={`${legal.pagina} ${estilos.pagina}`}>
      <CabeceraCuenta />
      <main id="contenido-principal" tabIndex={-1}>
        <article className={`texto-legal ${estilos.ayuda}`}>
          <header className={estilos.cabeza}>
            <KanVacio pose="respondiendo" tamano="chico" />
            <div>
              <h1>¿En qué te ayudamos?</h1>
              <p>Las dudas más comunes sobre comprar, vender y tu cuenta. Tocá una pregunta para ver la respuesta.</p>
            </div>
          </header>

          <nav className={estilos.indice} aria-label="Temas">
            {GRUPOS.map((g) => (
              <a key={g.id} href={`#${g.id}`}>
                <i className={`ti ${g.icono}`} aria-hidden="true" /> {g.titulo}
              </a>
            ))}
          </nav>

          {GRUPOS.map((g) => (
            <section key={g.id} id={g.id} className={estilos.grupo} aria-labelledby={`titulo-${g.id}`}>
              <h2 id={`titulo-${g.id}`}>
                <i className={`ti ${g.icono}`} aria-hidden="true" /> {g.titulo}
              </h2>
              {g.preguntas.map((q) => (
                <details key={q.p} className={estilos.pregunta}>
                  <summary>{q.p}</summary>
                  {q.r.map((parrafo) => (
                    <p key={parrafo}>
                      <ConFormato texto={parrafo} />
                    </p>
                  ))}
                </details>
              ))}
            </section>
          ))}

          <section className={estilos.contacto} aria-labelledby="titulo-contacto">
            <h2 id="titulo-contacto">¿No encontraste tu respuesta?</h2>
            <p>
              Si ya tenés cuenta, preguntale a Kan en el <Link href="/chat">Chat</Link>: conoce el mercado y te responde al momento. Si no, escribinos a{" "}
              <CorreoContacto />.
            </p>
          </section>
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
