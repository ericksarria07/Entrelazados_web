// Lo que ve un administrador que todavía no activó la verificación en dos pasos, en lugar de cualquier
// página con sesión: para ellos es obligatoria (lib/sesion.ts le quita los permisos mientras tanto).
// Al guardar los códigos de respaldo se recarga y aparece la página que quería abrir.
import comun from "@/app/estilos/comun.module.css";
import CabeceraCuenta from "@/componentes/CabeceraCuenta";
import PiePagina from "@/componentes/sitio/PiePagina";
import { estadoDosPasos } from "@/lib/dos-pasos";
import perfil from "../perfil/perfil.module.css";
import estilos from "./aceptar.module.css";
import ActivarDosPasosCliente from "./ActivarDosPasosCliente";

export default async function ActivarDosPasos({ usuarioId }: { usuarioId: number }) {
  const estado = await estadoDosPasos(usuarioId);
  return (
    <div className={`${comun.pagina} ${perfil.pagina} ${estilos.aceptar}`}>
      <CabeceraCuenta />
      <main className="profile-container" id="contenido-principal" tabIndex={-1}>
        <div className="profile-card">
          <div className="profile-body">
            <h1>Activa la verificación en dos pasos</h1>
            <p>
              Las cuentas de administrador pueden ver y cambiar los datos de todo el sitio, así que necesitan algo más que la contraseña
              para entrar. Actívala para seguir: después, cada vez que entres te pediremos también un código.
            </p>
            <ActivarDosPasosCliente estado={estado} />
          </div>
        </div>
      </main>
      <PiePagina enlaces={[["/", "Portada"]]} />
    </div>
  );
}
