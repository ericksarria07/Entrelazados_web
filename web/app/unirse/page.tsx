// /unirse: crear una cuenta de proveedor o emprendedor (ROADMAP 2.2). /unirse.html redirige aquí.
import Link from "next/link";
import type { Metadata } from "next";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import FormularioRegistro from "./_componentes/FormularioRegistro";
import acceso from "@/app/estilos/acceso.module.css";
import estilos from "./unirse.module.css";
import ImagenFija from "@/componentes/ImagenFija";
import { LOGO } from "@/componentes/imagenes-fijas";

export const metadata: Metadata = { title: "Registro" };

export default function PaginaUnirse() {
  return (
    <div className={`${acceso.pagina} ${estilos.pagina}`}>
      <CabeceraCuenta />

      <main className="main-container" id="contenido-principal" tabIndex={-1}>
        <div className="register-card">
          <ImagenFija src={LOGO} alt="Logo EntreLazados" className="register-logo logo-marca" width={110} height={101} />

          <h2>Crear Cuenta</h2>
          <p className="subtitle">Elige tu perfil y completa el formulario para comenzar</p>

          <FormularioRegistro />

          <div className="divider">
            <span>¿Ya tienes cuenta?</span>
          </div>

          <p style={{ fontSize: 13 }}>
            <Link href="/login" className="register-link">
              Inicia sesión aquí
            </Link>
          </p>
        </div>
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
