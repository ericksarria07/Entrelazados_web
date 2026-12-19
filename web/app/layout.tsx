// ==========================================================================
// LAYOUT RAÍZ DE LAS PÁGINAS EN REACT (Fase 2)
//
// Todas las páginas pasan por aquí y reciben:
//   - las letras Nunito (títulos y botones), Noto Sans (texto) y Source Sans 3 (cifras), con
//     next/font: se sirven desde el sitio, sin pedirlas a Google en cada visita,
//   - los íconos Tabler (npm, versión fija),
//   - los colores base y el modo oscuro (app/estilos/tema.css, el mismo de siempre),
//   - el script del tema antes de pintar (sin parpadeo), "Saltar al contenido"
//     y el botón de modo oscuro,
//   - los avisos y ventanas propias (componentes/Avisos.tsx),
//   - en Vercel, Web Analytics y Speed Insights (componentes/Medicion.tsx).
// ==========================================================================
import "@tabler/icons-webfont/dist/tabler-icons.min.css";
import type { Metadata } from "next";
import { Noto_Sans, Nunito, Source_Sans_3 } from "next/font/google";
import AvisoCookies from "@/componentes/AvisoCookies";
import Avisos from "@/componentes/Avisos";
import BotonTema from "@/componentes/BotonTema";
import Medicion from "@/componentes/Medicion";
import { urlDelSitio } from "@/lib/config";
import { DESCRIPCION_SITIO, OPEN_GRAPH_BASE } from "@/lib/metadatos";
import { SCRIPT_TEMA } from "@/lib/script-tema";
import "./estilos/base.css";
import "./estilos/tema.css";
import "./estilos/avisos.css";
import "./estilos/diseno-cuero.css"; // estilo de cuero y pespunte de todo el sitio

// Sin la cursiva: eran 2 archivos más (~75 KB) que todo teléfono descargaba al entrar, para 7 textos chicos
// (<em> y notas); el navegador inclina la normal en su lugar
const fuente = Source_Sans_3({
  subsets: ["latin"],
  variable: "--fuente-base",
  display: "swap",
});
// Redondeada, para títulos, logo y botones (antes Arial Rounded, que no viene en Android)
const redonda = Nunito({ subsets: ["latin"], variable: "--fuente-redonda", display: "swap" });
// Para todo el texto (antes Leelawadee, que solo viene en Windows)
const texto = Noto_Sans({ subsets: ["latin"], variable: "--fuente-texto", display: "swap" });

// metadataBase: con él, las imágenes y enlaces de Open Graph salen con la dirección completa
// (WhatsApp y Facebook no entienden rutas relativas). La imagen para compartir la arma
// app/opengraph-image.tsx.
export const metadata: Metadata = {
  metadataBase: new URL(urlDelSitio()),
  title: { default: "EntreLazados", template: "%s - EntreLazados" },
  description: DESCRIPCION_SITIO,
  icons: { icon: "/logo.png" },
  openGraph: OPEN_GRAPH_BASE,
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // El script cambia data-tema antes de que React hidrate
    <html lang="es" className={`${fuente.variable} ${redonda.variable} ${texto.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
        {/* La textura de cuero va de fondo en el recuadro principal de casi todas las páginas: desde el CSS
            el navegador la descubría tarde y era lo último en pintarse (LCP). Pesa 26 KB. */}
        <link rel="preload" href="/textura.webp" as="image" type="image/webp" />
      </head>
      <body>
        <a className="saltar-contenido" href="#contenido-principal">
          Saltar al contenido
        </a>
        {children}
        <BotonTema />
        <Avisos />
        <AvisoCookies />
        {process.env.VERCEL && <Medicion />}
      </body>
    </html>
  );
}
