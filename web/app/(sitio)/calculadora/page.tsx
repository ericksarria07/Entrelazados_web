// /calculadora: cuánto material hace falta para un pedido de calzado o marroquinería, con precios y
// proveedores reales del mercado. Pública; con sesión ordena por distancia y deja comprar.
import type { Metadata } from "next";
import Cabecera from "@/componentes/sitio/Cabecera";
import BarraSecciones from "@/componentes/sitio/BarraSecciones";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import { OPEN_GRAPH_BASE } from "@/lib/metadatos";
import { MATERIALES, NOMBRE_UNIDAD, PRODUCTOS } from "@/lib/calculadora-reglas";
import Calculadora from "./_componentes/Calculadora";
import estilos from "./calculadora.module.css";

const DESCRIPCION = "Calculá cuánto cuero, suelas, hilo y herrajes necesitás para tus botas, sandalias o carteras, con precios reales del mercado de Nicaragua.";

export const metadata: Metadata = {
  title: "Calculadora de materiales",
  description: DESCRIPCION,
  alternates: { canonical: "/calculadora" },
  openGraph: { ...OPEN_GRAPH_BASE, title: "Calculadora de materiales - EntreLazados", description: DESCRIPCION, url: "/calculadora" },
};

// La tabla se manda a la página para mostrar y ajustar los consumos (las RegExp no viajan al navegador)
const productos = Object.entries(PRODUCTOS).map(([clave, p]) => ({ clave, nombre: p.nombre, porPar: p.porPar, consumo: p.consumo as Record<string, number> }));
const materiales = Object.fromEntries(Object.entries(MATERIALES).map(([clave, m]) => [clave, { nombre: m.nombre, unidad: NOMBRE_UNIDAD[m.unidad][1], desperdicio: m.desperdicio }]));

export default function PaginaCalculadora() {
  return (
    <div className={`${comun.pagina} ${estilos.pagina}`}>
      <Cabecera ubicacion={false}>
        <div style={{ flex: 1 }} />
      </Cabecera>
      <BarraSecciones />
      <main id="contenido-principal" tabIndex={-1} className={estilos.principal}>
        <Calculadora productos={productos} materiales={materiales} />
      </main>
      <PiePagina />
    </div>
  );
}
