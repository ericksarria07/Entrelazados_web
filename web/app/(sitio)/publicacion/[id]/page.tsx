// /publicacion/[id]: la página de una publicación que se puede compartir. Se arma en el
// servidor (carga rápido y los buscadores y WhatsApp leen el título, el precio y la foto).
// No pide sesión; comprar, escribir y denunciar sí.
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import FotoOferta from "@/componentes/FotoOferta";
import BotonSeguir from "@/componentes/sitio/BotonSeguir";
import Cabecera from "@/componentes/sitio/Cabecera";
import Denunciar from "@/componentes/sitio/Denunciar";
import PiePagina from "@/componentes/sitio/PiePagina";
import BarraPublica from "@/app/(sitio)/_componentes/BarraPublica";
import comun from "@/app/estilos/comun.module.css";
import mercado from "@/app/estilos/mercado.module.css";
import perfil from "@/app/(sitio)/perfil-publico/perfil-publico.module.css";
import { estrellasFijas, plural } from "@/lib/cliente/formatos";
import { ErrorHttp } from "@/lib/http";
import { OPEN_GRAPH_BASE } from "@/lib/metadatos";
import { type Publicacion, publicacionPublica } from "@/lib/publicacion";
import { situacionSeguimiento } from "@/lib/seguimientos";
import { datosDeSesionDesdeCookies, type DatosSesion } from "@/lib/sesion";
import { Compartir, Galeria } from "./_componentes/Cliente";
import estilos from "./publicacion.module.css";

type Props = { params: Promise<{ id: string }> };

async function cargar(id: string, usuarioId: number | null): Promise<Publicacion | { error: [string, string] }> {
  await connection();
  try {
    return await publicacionPublica(id, usuarioId);
  } catch (e) {
    if (e instanceof ErrorHttp && e.status === 404)
      return { error: ["Publicación no disponible", "Esta publicación no existe, se borró o su proveedor ya no está activo."] };
    return { error: ["No se pudo cargar la publicación", "Revisa tu conexión e inténtalo de nuevo."] };
  }
}

const dinero = (n: number) => `C$ ${n.toLocaleString("es-NI", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await cargar((await params).id, null);
  if ("error" in p) return { title: "Publicación", robots: { index: false } };
  const descripcion = `${dinero(p.precio)} ${p.unidad} · ${p.categoria} · ${p.proveedor}${p.departamento ? `, ${p.departamento}` : ""}${
    p.descripcion ? `. ${p.descripcion.slice(0, 120)}` : ""
  }`;
  const url = `/publicacion/${p.id}`;
  return {
    title: p.titulo,
    description: descripcion,
    alternates: { canonical: url },
    openGraph: {
      ...OPEN_GRAPH_BASE,
      title: `${p.titulo} · ${dinero(p.precio)}`,
      description: descripcion,
      url,
      ...(p.fotos[0] ? { images: [{ url: p.fotos[0], alt: `Foto de ${p.titulo}` }] } : {}),
    },
  };
}

function TarjetaError({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <section className="tarjeta error-perfil">
      <i className="ti ti-package-off" aria-hidden="true" />
      <h1>{titulo}</h1>
      <p>{texto}</p>
      <Link href="/mercado" className="btn-primary" style={{ textDecoration: "none" }}>
        <i className="ti ti-building-store" aria-hidden="true" /> Ir al Mercado
      </Link>
    </section>
  );
}

function Acciones({ p, sesion, loSigo }: { p: Publicacion; sesion: DatosSesion | null; loSigo: boolean | null }) {
  const rol = (sesion?.rol || "").toLowerCase();
  const esMia = sesion?.id === p.proveedorId;
  const volver = `/login?volver=${encodeURIComponent(`/publicacion/${p.id}`)}`;
  let comprar = null;
  if (!sesion) {
    comprar = !p.Agotada && (
      <Link className="btn-primary" href={volver}>
        <i className="ti ti-login" aria-hidden="true" /> Inicia sesión para comprar
      </Link>
    );
  } else if (rol === "emprendedor" && !esMia) {
    if (p.SolicitudAbierta)
      comprar = (
        <Link className="btn-primary" href="/dashboard">
          <i className="ti ti-clock" aria-hidden="true" /> Ver mi solicitud
        </Link>
      );
    else if (p.ConPujas)
      comprar = (
        <Link className="btn-primary" href="/mercado#tab-auctions">
          <i className="ti ti-gavel" aria-hidden="true" /> Ver en subastas
        </Link>
      );
    else if (!p.Agotada)
      comprar = (
        <Link className="btn-primary" id="btn-comprar-publicacion" href={`/mercado?oferta=${p.id}&comprar=1`}>
          <i className="ti ti-shopping-cart" aria-hidden="true" /> Solicitar compra
        </Link>
      );
  }
  return (
    <div className="perfil-acciones">
      {comprar}
      {!esMia && (
        <Link className="btn-sm" href={sesion ? `/chat?contacto=${p.proveedorId}` : volver}>
          <i className="ti ti-message-circle" aria-hidden="true" /> Escribir al proveedor
        </Link>
      )}
      {esMia && (
        <Link className="btn-sm" href={`/mercado?oferta=${p.id}`}>
          <i className="ti ti-edit" aria-hidden="true" /> Editar en el Mercado
        </Link>
      )}
      {loSigo !== null && <BotonSeguir proveedorId={p.proveedorId} nombre={p.proveedor} loSigo={loSigo} />}
      <Compartir titulo={p.titulo} />
      {sesion && !esMia && <Denunciar que={{ tipo: "Publicacion", ofertaId: p.id, titulo: p.titulo }} />}
    </div>
  );
}

function Vista({ p, sesion, loSigo }: { p: Publicacion; sesion: DatosSesion | null; loSigo: boolean | null }) {
  const icono = p.categoria.toLowerCase().includes("cuero") ? "ti-paw" : "ti-shoe";
  return (
    <article className="tarjeta publicacion" aria-labelledby="titulo-publicacion">
      <Galeria fotos={p.fotos} titulo={p.titulo} icono={icono} />
      <div className="publicacion-datos">
        <div className="listing-badges">
          {p.Agotada && <span className="badge badge-agotada">Agotado</span>}
          <span className="badge badge-mat">{p.categoria}</span>
          {p.subastaId && !p.Agotada && (
            <span className="badge badge-mat">
              <i className="ti ti-gavel" aria-hidden="true" /> En subasta
            </span>
          )}
        </div>
        <h1 id="titulo-publicacion">{p.titulo}</h1>
        <p className="publicacion-precio">
          <strong>{dinero(p.precio)}</strong> <span>{p.unidad}</span>
        </p>
        {p.escalones.length > 0 && (
          <ul className="publicacion-volumen" aria-label="Precio por cantidad">
            {p.escalones.map((e) => (
              <li key={e.desde}>
                Desde {numero(e.desde)} ({p.unidad}): <strong>{dinero(e.precio)}</strong> c/u
              </li>
            ))}
          </ul>
        )}
        {p.CantidadDisponible !== null && p.CantidadDisponible > 0 && (
          <p className="publicacion-quedan">
            Quedan {numero(p.CantidadDisponible)} ({p.unidad})
          </p>
        )}
        {p.Agotada && <p className="publicacion-quedan">Por ahora no tiene más. Escríbele al proveedor para saber cuándo vuelve a tener.</p>}
        {p.descripcion && <p className="publicacion-descripcion">{p.descripcion}</p>}

        <div className="publicacion-proveedor">
          {p.fotoProveedor && (
            <span className="publicacion-avatar">
              <FotoOferta src={p.fotoProveedor} alt="" fill sizes="36px" />
            </span>
          )}
          <Link href={`/perfil-publico?id=${p.proveedorId}`} className="publicacion-nombre">
            {p.proveedor}
          </Link>
          {p.verificado && (
            <span className="badge badge-verified" title="La administración de EntreLazados verificó a este proveedor">
              <i className="ti ti-shield-check" aria-hidden="true" /> Verificado
            </span>
          )}
          <div className="publicacion-meta">
            {p.totalCalificaciones && p.calificacion !== null ? (
              <span aria-label={`${p.calificacion} de 5 estrellas, ${plural(p.totalCalificaciones, "calificación", "calificaciones")}`}>
                <span className="estrellas-fijas" aria-hidden="true">
                  {estrellasFijas(p.calificacion)}
                </span>{" "}
                ({p.totalCalificaciones})
              </span>
            ) : (
              <span>Sin calificaciones</span>
            )}
            {p.departamento && (
              <span>
                <i className="ti ti-map-pin" aria-hidden="true" /> {p.departamento}
              </span>
            )}
            <span>
              <i className="ti ti-calendar" aria-hidden="true" /> Publicada el{" "}
              {new Date(p.publicada).toLocaleDateString("es-NI", { day: "numeric", month: "long", year: "numeric" })}
            </span>
          </div>
        </div>

        <Acciones p={p} sesion={sesion} loSigo={loSigo} />
      </div>
    </article>
  );
}

export default async function PaginaPublicacion({ params }: Props) {
  const sesion = await datosDeSesionDesdeCookies();
  const p = await cargar((await params).id, sesion?.id ?? null);
  // Seguir al proveedor: solo un emprendedor (null = no se muestra el botón)
  const loSigo =
    !("error" in p) && sesion && (sesion.rol || "").toLowerCase().trim() === "emprendedor" && sesion.id !== p.proveedorId
      ? (await situacionSeguimiento(sesion.id, p.proveedorId)).loSigo
      : null;
  const conSesion = !!sesion;

  return (
    <div className={`${comun.pagina} ${mercado.pagina} ${perfil.pagina} ${estilos.pagina}`}>
      <Cabecera ubicacion={false}>
        <div style={{ flex: 1 }} />
      </Cabecera>

      <BarraPublica conSesion={conSesion} />

      <span id="contenido-principal" tabIndex={-1} />
      <main id="app">{"error" in p ? <TarjetaError titulo={p.error[0]} texto={p.error[1]} /> : <Vista p={p} sesion={sesion} loSigo={loSigo} />}</main>

      <PiePagina
        enlaces={[
          [conSesion ? "/inicio" : "/", "Inicio"],
          ["/mercado", "Mercado"],
          ["/perfil", "Mi Perfil"],
        ]}
      />
    </div>
  );
}
