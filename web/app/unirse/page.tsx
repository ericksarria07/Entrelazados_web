// /unirse: crear una cuenta de proveedor o emprendedor (ROADMAP 2.2). /unirse.html redirige aquí.
// En dos pantallas: primero se elige el perfil y después se llenan los datos (_componentes/Registro.tsx).
import Link from "next/link";
import type { Metadata } from "next";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import Registro from "./_componentes/Registro";
import acceso from "@/app/estilos/acceso.module.css";
import estilos from "./unirse.module.css";

export const metadata: Metadata = { title: "Registro" };

export default function PaginaUnirse() {
  return (
    <div className={`${acceso.pagina} ${estilos.pagina}`}>
      <CabeceraCuenta />

      <main className="main-container" id="contenido-principal" tabIndex={-1}>
        {/* BotID solo existe en Vercel: en local y en el CI no se carga */}
        <Registro revisarRobots={Boolean(process.env.VERCEL_ENV)} />
      </main>

      <footer>
        <p>EntreLazados © 2026 - Mercado Digital de Materia Prima y Calzado</p>
        <p style={{ marginTop: 8 }}>
          <Link href="/">Inicio</Link> | <Link href="/mercado">Mercado</Link> | <Link href="/login">Iniciar Sesión</Link>
        </p>
        <p style={{ marginTop: 8 }}>
          <Link href="/terminos">Términos</Link> | <Link href="/privacidad">Privacidad</Link>
        </p>
      </footer>
    </div>
  );
}
