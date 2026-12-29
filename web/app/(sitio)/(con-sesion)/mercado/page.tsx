// /mercado: ofertas, subastas en vivo, mapa, favoritos y publicar (antes mercado.html, ROADMAP 2.7)
import type { Metadata } from "next";
import Kan from "@/componentes/sitio/Kan";
import PiePagina from "@/componentes/sitio/PiePagina";
import comun from "@/app/estilos/comun.module.css";
import mercado from "@/app/estilos/mercado.module.css";
import { listarCategorias } from "@/lib/categorias";
import { registrarError } from "@/lib/errores";
import { VERSION_LEGAL } from "@/lib/legal";
import { listarOfertas } from "@/lib/lista-ofertas";
import { consultaOfertas, filtrosDeLaDireccion } from "@/lib/mercado-reglas";
import { datosDeSesionDesdeCookies } from "@/lib/sesion";
import Mercado from "./_componentes/Mercado";
import type { DatosIniciales } from "./_componentes/tipos";

export const metadata: Metadata = { title: "Mercado de Materia Prima" };

// Si la base o el servicio de distancias tardan más, la página sale sin las ofertas y las pide el navegador
const ESPERA_MS = 1500;

// La primera página de ofertas y las categorías, ya listas para pintarlas en el servidor. null: las pide
// el navegador, como hacía siempre
async function datosIniciales(params: Record<string, string | string[] | undefined>): Promise<DatosIniciales | null> {
  const usuario = await datosDeSesionDesdeCookies();
  // El layout muestra otra pantalla en su lugar (login, términos o dos pasos)
  if (!usuario || usuario.terminosVersion !== VERSION_LEGAL || usuario.dosPasosPendiente) return null;
  const { texto, categoria, km, fijo } = filtrosDeLaDireccion((n) => [params[n]].flat()[0] ?? null);
  if (categoria === null) return null;
  const consulta = consultaOfertas({ q: texto.trim(), categoria, km }, fijo, 1);

  let reloj: ReturnType<typeof setTimeout> | undefined;
  const datos = Promise.all([listarOfertas(consulta, usuario.id), listarCategorias()])
    // Igual que por la API: fechas y números como llegan en el JSON
    .then(([ofertas, categorias]) => JSON.parse(JSON.stringify({ marca: crypto.randomUUID(), consulta: consulta.toString(), ofertas, categorias })) as DatosIniciales)
    .catch(async (err) => {
      console.error("❌ Error al armar el Mercado:", (err as Error).message);
      await registrarError(err, { metodo: "GET", ruta: "/mercado" });
      return null;
    });
  const tope = new Promise<null>((listo) => {
    reloj = setTimeout(() => listo(null), ESPERA_MS);
  });
  return Promise.race([datos, tope]).finally(() => clearTimeout(reloj));
}

export default async function PaginaMercado({ searchParams }: PageProps<"/mercado">) {
  const inicial = await datosIniciales(await searchParams);
  return (
    <div className={`${comun.pagina} ${mercado.pagina}`}>
      <Mercado inicial={inicial} />

      <PiePagina
        enlaces={[
          ["/inicio", "Inicio"],
          ["/mercado", "Mercado"],
          ["/chat", "Chat"],
          ["/perfil", "Mi Perfil"],
        ]}
      />
      <Kan contexto="mercado" />
    </div>
  );
}
