// /verificar?token=...: el enlace que llega por correo al registrarse (ROADMAP 2.1).
// Primera página en React. La vieja /verificar.html redirige aquí (next.config.ts),
// así que los enlaces de correos ya enviados siguen funcionando.
import type { Metadata } from "next";
import { Suspense } from "react";
import Verificacion, { Cargando } from "./_componentes/Verificacion";
import tarjeta from "@/app/estilos/tarjeta-sola.module.css";
import estilos from "./verificar.module.css";
import ImagenFija from "@/componentes/ImagenFija";
import { LOGO } from "@/componentes/imagenes-fijas";

export const metadata: Metadata = {
  title: "Confirmar correo",
  robots: { index: false },
  // El token va en la URL: que no viaje a otros sitios
  referrer: "no-referrer",
};

export default function PaginaVerificar() {
  return (
    <div className={`${tarjeta.pagina} ${estilos.pagina}`}>
      <main className="tarjeta" id="contenido-principal" tabIndex={-1}>
        <ImagenFija className="logo logo-marca" src={LOGO} alt="EntreLazados" width={61} height={56} />
        <Suspense fallback={<Cargando />}>
          <Verificacion />
        </Suspense>
      </main>
    </div>
  );
}
