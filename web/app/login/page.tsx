// /login: iniciar sesión (ROADMAP 2.2). /login.html redirige aquí.
import Link from "next/link";
import type { Metadata } from "next";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import FormularioLogin from "./_componentes/FormularioLogin";
import acceso from "@/app/estilos/acceso.module.css";
import estilos from "./login.module.css";
import ImagenFija from "@/componentes/ImagenFija";
import { LOGO } from "@/componentes/imagenes-fijas";
import PiePagina from "@/componentes/sitio/PiePagina";
import KanGlobo from "@/componentes/sitio/KanGlobo";
import PanelVentajas from "@/componentes/sitio/PanelVentajas";

export const metadata: Metadata = { title: "Iniciar Sesión" };

export default function PaginaLogin() {
  return (
    <div className={`${acceso.pagina} ${estilos.pagina}`}>
      <CabeceraCuenta />

      <main className="main-container" id="contenido-principal" tabIndex={-1}>
        <div className={acceso.escena}>
          <KanGlobo pose="saludando" className={acceso.ladoKan}>
            ¡Qué onda! Entrá y buscá tu material cerca de tu taller.
          </KanGlobo>

          <div className="login-card">
            <ImagenFija src={LOGO} alt="Logo EntreLazados" className="login-logo logo-marca" width={110} height={101} />

            <h2>Iniciar Sesión</h2>
            <p className="subtitle">Ingresa tu correo y contraseña para ingresar a la plataforma</p>

            <FormularioLogin />

            <div className="divider">
              <span>¿No tienes cuenta?</span>
            </div>

            <p style={{ fontSize: 13 }}>
              <Link href="/unirse" className="register-link">
                Regístrate aquí
              </Link>
            </p>
          </div>

          <PanelVentajas
            id="ventajas-cuenta"
            icono="ti-needle-thread"
            titulo="Con tu cuenta podés"
            className={acceso.ladoPanel}
            ventajas={[
              { icono: "ti-map-pin", texto: "Comparar precios según la distancia a tu taller." },
              { icono: "ti-messages", texto: "Negociar por chat directo con quien vende." },
              { icono: "ti-receipt", texto: "Cerrar cada trato con su comprobante." },
            ]}
          />
        </div>
      </main>

      <PiePagina
        enlaces={[
          ["/inicio", "Inicio"],
          ["/mercado", "Mercado"],
          ["/chat", "Chat"],
          ["/perfil", "Mi Perfil"],
        ]}
      />
    </div>
  );
}
