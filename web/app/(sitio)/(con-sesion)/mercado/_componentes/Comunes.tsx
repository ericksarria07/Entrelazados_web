// Piezas que comparten las pestañas del Mercado: paginación, enlace al perfil, estrellas
// y la tarjeta de una publicación (lista de ofertas y favoritos)
"use client";
import Link from "next/link";
import type { Oferta, Pagina } from "./tipos";
import Denunciar from "@/componentes/sitio/Denunciar";
import FotoOferta from "@/componentes/FotoOferta";
import { textoDistancia } from "@/lib/distancias-reglas";
import { textoEscalon } from "@/lib/volumen-reglas";
import PortadaMaterial from "@/componentes/sitio/PortadaMaterial";

export function Paginacion({ datos, ir }: { datos: Pagina<unknown> | null; ir: (p: number) => void }) {
  if (!datos || datos.total === 0 || datos.paginas <= 1) return null;
  return (
    <>
      <button className="btn-sm" disabled={datos.pagina <= 1} onClick={() => ir(datos.pagina - 1)}>
        <i className="ti ti-chevron-left" aria-hidden="true" /> Anterior
      </button>
      <span>
        Página <strong>{datos.pagina}</strong> de {datos.paginas} · {datos.total} resultado{datos.total === 1 ? "" : "s"}
      </span>
      <button className="btn-sm" disabled={datos.pagina >= datos.paginas} onClick={() => ir(datos.pagina + 1)}>
        Siguiente <i className="ti ti-chevron-right" aria-hidden="true" />
      </button>
    </>
  );
}

// Nombre del proveedor que lleva a su perfil público
export const EnlacePerfil = ({ id, nombre }: { id: number; nombre: string }) => (
  <Link className="enlace-perfil" href={`/perfil-publico?id=${Number(id)}`} title={`Ver el perfil de ${nombre}`}>
    {nombre}
  </Link>
);

// Corazón relleno: los íconos "-filled" no están en la fuente que carga el sitio.
// El \uFE0E evita que el celular lo cambie por un emoji.
export const CORAZON = "♥\uFE0E";

// "★ 4.5 (3)" o "Sin calificaciones"
export function Estrellas({ promedio, total }: { promedio?: number | null; total?: number | null }) {
  if (!total) return <span className="sin-calificar">Sin calificaciones</span>;
  return (
    <span
      className="estrellas"
      title={`${promedio} de 5 en ${total} trato${total === 1 ? "" : "s"} completado${total === 1 ? "" : "s"}`}
    >
      <span aria-hidden="true">★</span> {Number(promedio).toFixed(1)} <small>({total})</small>
    </span>
  );
}

export function TarjetaOferta({
  oferta,
  miId,
  miRol,
  guardada,
  ocupada,
  alFavorito,
  alComprar,
  alGrupo,
  alEditar,
  alEliminar,
  alAgotada,
}: {
  oferta: Oferta;
  miId: number;
  miRol: string;
  guardada: boolean;
  ocupada: boolean;
  alFavorito: (id: number) => void;
  alComprar: (o: Oferta) => void;
  alGrupo?: (o: Oferta) => void;
  alEditar: (o: Oferta) => void;
  alEliminar: (id: number) => void;
  alAgotada: (o: Oferta) => void;
}) {
  const esAdmin = miRol === "administrador" || miRol === "admin";
  const fotos = oferta.Fotos ?? [];
  const esDueno = miId === Number(oferta.ProveedorID);
  const id = Number(oferta.OfertaID);
  const textoFav = guardada ? "Quitar de favoritos" : "Guardar en favoritos";

  return (
    <article className="listing-card" data-oferta={id}>
      <div className="listing-top">
        <div className="listing-avatar">
          {fotos.length ? (
            <FotoOferta src={fotos[0]} alt={`Foto de ${oferta.TituloMaterial}`} width={60} height={60} sizes="60px" />
          ) : (
            <PortadaMaterial categoria={oferta.NombreCategoria} />
          )}
        </div>
        <div className="listing-info">
          <h3 className="listing-name">
            <Link href={`/publicacion/${id}`} className="listing-enlace">
              {oferta.TituloMaterial}
            </Link>
          </h3>
          <div className="listing-sub">
            <EnlacePerfil id={oferta.ProveedorID} nombre={oferta.NombreProveedor || "Proveedor local"} /> ·{" "}
            <Estrellas promedio={oferta.CalificacionProveedor} total={oferta.TotalCalificaciones} />
            {oferta.Departamento && ` · ${oferta.Departamento}`}
            {oferta.Distancia && (
              <>
                {" · "}
                {/* Espacio duro entre el número y su unidad: "1 h" no se parte en dos líneas */}
                <span className="listing-distancia">{textoDistancia(oferta.Distancia).replace(/(\d) (km|h|min)/g, "$1\u00a0$2")}</span>
              </>
            )}
          </div>
          <div className="listing-badges">
            {oferta.ProveedorVerificado && (
              <span className="badge badge-verified" title="La administración de EntreLazados verificó a este proveedor">
                <i className="ti ti-shield-check" style={{ fontSize: 10 }} aria-hidden="true" /> Verificado
              </span>
            )}
            {oferta.Agotada && <span className="badge badge-agotada">Agotado</span>}
            <span className="badge badge-mat">{oferta.NombreCategoria}</span>
            {fotos.length > 0 && (
              <span className="badge badge-mat">
                <i className="ti ti-photo" aria-hidden="true" /> {fotos.length} foto(s)
              </span>
            )}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          {/* El precio va en una etiqueta de cuero (app/estilos/diseno-cuero.css) */}
          <div className="etiqueta-cuero">
            <div className="listing-price">C$ {parseFloat(String(oferta.Precio)).toFixed(2)}</div>
            <div className="listing-punit">{oferta.UnidadMedida}</div>
          </div>
          {(oferta.EscalonesPrecio ?? []).length > 0 && (
            <ul className="listing-volumen" aria-label="Precio por cantidad" data-volumen={id}>
              {oferta.EscalonesPrecio!.map((e) => (
                <li key={e.desde}>{textoEscalon(e)}</li>
              ))}
            </ul>
          )}
          {oferta.CantidadDisponible != null && oferta.CantidadDisponible > 0 && (
            <div className="listing-quedan">
              Quedan {oferta.CantidadDisponible.toLocaleString("es-NI", { maximumFractionDigits: 2 })}
            </div>
          )}
        </div>
      </div>
      {oferta.Descripcion && <p className="listing-desc">{oferta.Descripcion}</p>}
      <div className="listing-bottom" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {/* El corazón: no se puede guardar una publicación propia */}
        {!esDueno && (
          <button
            type="button"
            className="btn-fav"
            data-fav={id}
            aria-pressed={guardada}
            aria-label={`${textoFav}: ${oferta.TituloMaterial}`}
            title={textoFav}
            disabled={ocupada}
            onClick={() => alFavorito(id)}
          >
            {guardada ? <span aria-hidden="true">{CORAZON}</span> : <i className="ti ti-heart" aria-hidden="true" />}
          </button>
        )}
        {/* Comprar directo: solo emprendedores, y no si su subasta ya tiene pujas */}
        {miRol === "emprendedor" &&
          !esDueno &&
          (oferta.SolicitudAbierta ? (
            <Link href="/dashboard" className="btn-sm enlace-boton">
              <i className="ti ti-clock" aria-hidden="true" /> Ver mi solicitud
            </Link>
          ) : oferta.Agotada ? null : oferta.ConPujas ? (
            <button type="button" className="btn-sm" title="Su subasta ya tiene pujas: se vende ahí" onClick={() => alComprar(oferta)}>
              <i className="ti ti-gavel" aria-hidden="true" /> Ver en subastas
            </button>
          ) : (
            <button type="button" className="btn-sm cta" data-comprar={id} onClick={() => alComprar(oferta)}>
              <i className="ti ti-shopping-cart" aria-hidden="true" /> Solicitar compra
            </button>
          ))}
        {/* Comprar en grupo: solo si tiene precio por cantidad y se puede comprar directo */}
        {miRol === "emprendedor" && !esDueno && alGrupo && !oferta.Agotada && !oferta.ConPujas && (oferta.EscalonesPrecio ?? []).length > 0 && (
          <button type="button" className="btn-sm" data-grupo-oferta={id} onClick={() => alGrupo(oferta)}>
            <i className="ti ti-users-group" aria-hidden="true" /> Comprar en grupo
          </button>
        )}
        {/* "Contactar Proveedor" abre el chat con quien publicó (no con uno mismo) */}
        {esDueno ? (
          <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
            <i className="ti ti-user-check" aria-hidden="true" /> Tu publicación
          </span>
        ) : (
          <Link
            href={`/chat?contacto=${Number(oferta.ProveedorID)}`}
            className="btn-sm"
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <i className="ti ti-message-circle" aria-hidden="true" /> Contactar Proveedor
          </Link>
        )}
        {!esDueno && <Denunciar que={{ tipo: "Publicacion", ofertaId: id, titulo: oferta.TituloMaterial }} />}
        {/* Editar y eliminar: el dueño de la publicación y el administrador */}
        {esDueno && (miRol === "proveedor" || esAdmin) ? (
          <>
            <button
              type="button"
              className="btn-sm"
              style={{ marginLeft: "auto" }}
              data-agotada={id}
              aria-label={`${oferta.Agotada ? "Volver a vender" : "Marcar como agotada"}: ${oferta.TituloMaterial}`}
              onClick={() => alAgotada(oferta)}
            >
              <i className={`ti ${oferta.Agotada ? "ti-refresh" : "ti-package-off"}`} aria-hidden="true" /> {oferta.Agotada ? "Volver a vender" : "Agotada"}
            </button>
            <button className="btn-sm" onClick={() => alEditar(oferta)}>
              <i className="ti ti-pencil" aria-hidden="true" /> Editar
            </button>
            <button className="btn-sm" style={{ backgroundColor: "#c92a2a", color: "white", border: "none" }} onClick={() => alEliminar(id)}>
              <i className="ti ti-trash" aria-hidden="true" /> Eliminar
            </button>
          </>
        ) : esAdmin ? (
          <>
            <button className="btn-sm" style={{ marginLeft: "auto" }} onClick={() => alEditar(oferta)}>
              <i className="ti ti-pencil" aria-hidden="true" /> Admin: Editar
            </button>
            <button className="btn-sm" style={{ backgroundColor: "#d9480f", color: "white", border: "none" }} onClick={() => alEliminar(id)}>
              <i className="ti ti-shield-x" aria-hidden="true" /> Admin: Eliminar
            </button>
          </>
        ) : null}
      </div>
    </article>
  );
}
