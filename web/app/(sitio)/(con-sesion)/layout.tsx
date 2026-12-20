// Páginas que exigen sesión: sin cookie válida (vencida, cuenta suspendida o
// eliminada) se va a /login, antes de pintar nada. Si la cuenta no ha aceptado la versión vigente
// de los términos, sale esa pantalla en lugar de la página. Un administrador sin verificación en dos
// pasos ve la pantalla para activarla (es obligatoria para ellos).
import { redirect } from "next/navigation";
import { Suspense } from "react";
import PantallaCarga from "@/componentes/sitio/PantallaCarga";
import { VERSION_LEGAL } from "@/lib/legal";
import { datosDeSesionDesdeCookies } from "@/lib/sesion";
import AceptarTerminos from "./_componentes/AceptarTerminos";
import ActivarDosPasos from "./_componentes/ActivarDosPasos";

async function ExigirSesion({ children }: { children: React.ReactNode }) {
  const usuario = await datosDeSesionDesdeCookies();
  if (!usuario) redirect("/login");
  if (usuario.terminosVersion !== VERSION_LEGAL) return <AceptarTerminos yaAcepto={usuario.terminosVersion !== null} esAdmin={usuario.esAdmin || usuario.dosPasosPendiente} />;
  if (usuario.dosPasosPendiente) return <ActivarDosPasos usuarioId={usuario.id} />;
  return children;
}

export default function LayoutConSesion({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<PantallaCarga />}>
      <ExigirSesion>{children}</ExigirSesion>
    </Suspense>
  );
}
