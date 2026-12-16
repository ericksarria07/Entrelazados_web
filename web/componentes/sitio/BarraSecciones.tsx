// Barra de secciones (la sub-barra debajo de la cabecera), la misma en todas las páginas.
// Muestra las OTRAS secciones: la página en la que se está no aparece (en el mercado salen
// Inicio, Chat, Dashboard y Reportes; en el dashboard, Inicio, Mercado, Chat y Reportes...).
// Sin sesión, Chat y Dashboard llevan a iniciar sesión (como antes en la portada); Reportes
// solo sale con sesión y Panel Admin solo para administradores.
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import GlobitoChat from "./GlobitoChat";
import { useUsuario } from "./ProveedorSitio";

type Seccion = { href: string; texto: string; icono: string; conSesion?: boolean; soloAdmin?: boolean };

export default function BarraSecciones({ className = "" }: { className?: string }) {
  const usuario = useUsuario();
  const ruta = usePathname() || "/";
  const secciones: Seccion[] = [
    { href: usuario ? "/inicio" : "/", texto: "Inicio", icono: "home" },
    { href: "/mercado", texto: "Mercado", icono: "building-store" },
    { href: "/chat", texto: "Chat", icono: "message-circle" },
    { href: "/dashboard", texto: "Dashboard", icono: "chart-bar" },
    { href: "/reportes", texto: "Reportes", icono: "report-analytics", conSesion: true },
    { href: "/admin", texto: "Panel Admin", icono: "shield-check", soloAdmin: true },
  ];
  // "/" solo es la portada; las demás también cuentan con sus subrutas
  const estoyEn = (href: string) => (href === "/" ? ruta === "/" : ruta === href || ruta.startsWith(href + "/"));
  const visibles = secciones.filter(
    (s) => !estoyEn(s.href) && (!s.conSesion || usuario) && (!s.soloAdmin || usuario?.esAdmin)
  );

  return (
    <nav className={`sub-bar ${className}`.trim()} aria-label="Secciones">
      {visibles.map((s) => (
        <Link href={s.href} key={s.href} id={s.soloAdmin ? "nav-admin-link" : undefined}>
          <i className={`ti ti-${s.icono}`} aria-hidden="true" /> {s.texto}
          {s.href === "/chat" && usuario && <GlobitoChat />}
        </Link>
      ))}
    </nav>
  );
}
