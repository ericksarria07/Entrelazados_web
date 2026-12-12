// /restablecer: recuperar la contraseña (ROADMAP 2.2). /restablecer.html redirige aquí,
// así que los enlaces de los correos ya enviados (?token=...) siguen funcionando.
import type { Metadata } from "next";
import { Suspense } from "react";
import Restablecer, { Cargando } from "./_componentes/Restablecer";
import tarjeta from "@/app/estilos/tarjeta-sola.module.css";
import estilos from "./restablecer.module.css";
import ImagenFija from "@/componentes/ImagenFija";
import { LOGO } from "@/componentes/imagenes-fijas";

export const metadata: Metadata = {
  title: "Recuperar contraseña",
  robots: { index: false },
  // El token va en la URL: que no viaje a otros sitios
  referrer: "no-referrer",
};

export default function PaginaRestablecer() {
  return (
    <div className={`${tarjeta.pagina} ${estilos.pagina}`}>
      <main className="tarjeta" id="contenido-principal" tabIndex={-1}>
        <ImagenFija className="logo logo-marca" src={LOGO} alt="EntreLazados" width={61} height={56} />
        <Suspense fallback={<Cargando />}>
          <Restablecer />
        </Suspense>
      </main>
    </div>
  );
}
