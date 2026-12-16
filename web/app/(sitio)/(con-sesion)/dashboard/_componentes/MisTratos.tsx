// ==========================================================================
// MIS COMPRAS O MIS VENTAS (dashboard): las subastas ganadas o vendidas y las compras
// directas, con el chat para coordinar la entrega, el comprobante, botones
// para marcar cómo va el trato y, al completarlo, la calificación.
// ==========================================================================
"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar, confirmar, estampar, pedirCalificacion, pedirTexto } from "@/lib/cliente/avisos";
import { textoCantidad, totalCompra } from "@/lib/compras-reglas";
import { MAX_RONDAS, leerPrecioPropuesto, textoRonda } from "@/lib/negociacion-reglas";
import { DIAS_CONFIRMAR, LARGO_FALTA, loteDelTrato } from "@/lib/tratos-estados";
import { dinero, estrellasFijas, haceCuanto } from "@/lib/cliente/formatos";

type Trato = {
  id: number;
  origen: string;
  origenId: number | null;
  cantidad: number | null;
  precioUnitario?: number | null;
  // Negociar el precio: la propuesta que espera respuesta (deMi = la hice yo)
  propuesta?: { precio: number; deMi: boolean; rondas: number } | null;
  volverAPedir?: "si" | "abierta" | "agotada" | "en-subasta" | "no-disponible" | null;
  // Completar lo confirman los dos: alguien lo marcó y falta que la otra parte responda
  confirmacion?: { pedidaPorMi: boolean; pedidaEn: string; seCompletaEl: string } | null;
  unidad: string | null;
  estado: string;
  descripcion: string;
  soyProveedor: boolean;
  contraparte: string;
  contraparteId: number;
  fecha: string;
  monto: number;
  miCalificacion?: number | null;
  suCalificacion?: number | null;
};
type Pagina = { datos: Trato[]; total: number; pagina: number; paginas: number };

// Por qué una compra completada ya no se puede pedir otra vez (GET /api/tratos, volverAPedir)
const NO_SE_PUEDE_PEDIR: Record<string, string> = {
  abierta: "Ya tienes otra solicitud abierta de esto",
  agotada: "Agotada por ahora",
  "en-subasta": "Ahora se vende en subasta",
  "no-disponible": "Ya no está disponible",
};

const ESTADOS: Record<string, { texto: string; icono: string; clase: string }> = {
  Pendiente: { texto: "Pendiente", icono: "ti-hourglass", clase: "pendiente" },
  EnProceso: { texto: "En proceso", icono: "ti-truck-delivery", clase: "proceso" },
  Completado: { texto: "Completado", icono: "ti-circle-check", clase: "completado" },
  Cancelado: { texto: "Cancelado", icono: "ti-circle-x", clase: "cancelado" },
};
// Qué botones se ofrecen según el estado actual (Completado y Cancelado son finales)
type Accion = { estado: string; texto: string; icono: string; principal?: boolean };
const ACCIONES: Record<string, Accion[]> = {
  Pendiente: [
    { estado: "EnProceso", texto: "Pago y entrega acordados", icono: "ti-truck-delivery", principal: true },
    { estado: "Completado", texto: "Completado", icono: "ti-circle-check" },
    { estado: "Cancelado", texto: "Cancelar", icono: "ti-x" },
  ],
  EnProceso: [
    { estado: "Completado", texto: "Marcar completado", icono: "ti-circle-check", principal: true },
    { estado: "Cancelado", texto: "Cancelar", icono: "ti-x" },
  ],
};
// Una solicitud de compra: el proveedor responde; quien la hizo solo puede retirarla
const RESPONDER: Accion[] = [
  { estado: "EnProceso", texto: "Aceptar solicitud", icono: "ti-check", principal: true },
  { estado: "Cancelado", texto: "Rechazar", icono: "ti-x" },
];
const RETIRAR: Accion[] = [{ estado: "Cancelado", texto: "Retirar solicitud", icono: "ti-x" }];
const esSolicitud = (t: Trato) => t.origen === "Oferta" && t.estado === "Pendiente";
// Con una propuesta de precio en curso, la solicitud no se acepta a ciegas: se responde la propuesta
const accionesDe = (t: Trato) =>
  esSolicitud(t)
    ? t.soyProveedor
      ? RESPONDER.filter((a) => !(t.propuesta && a.estado === "EnProceso"))
      : RETIRAR
    : t.confirmacion
      ? // Con la petición de completar en curso: se responde con «Confirmar» o «Falta algo» (o se cancela)
        (ACCIONES[t.estado] || []).filter((a) => a.estado === "Cancelado")
      : ACCIONES[t.estado] || [];
const dia = (f: string) => new Date(f).toLocaleDateString("es-NI", { day: "numeric", month: "long" });
const POR_PAGINA = 5;

export default function MisTratos({
  rol,
  alCambiarTotales,
}: {
  rol: string;
  alCambiarTotales: () => void;
}) {
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Pagina | null>(null);
  const [ocupado, setOcupado] = useState<number | null>(null);
  const [version, setVersion] = useState(0);

  const cargar = useCallback(async (p: number): Promise<void> => {
    try {
      const res = await api(`/api/tratos?pagina=${p}&porPagina=${POR_PAGINA}`);
      if (!res.ok) throw new Error("sin datos");
      const d = (await res.json()) as Pagina;
      if (d.datos.length === 0 && d.total > 0 && p > 1) {
        setPagina(d.paginas);
        return;
      }
      setDatos(d);
    } catch {
      setDatos(null);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => cargar(pagina), 0);
    return () => clearTimeout(t);
  }, [cargar, pagina, version]);

  async function calificar(t: Trato) {
    const id = Number(t.id);
    const calificacion = await pedirCalificacion(t.contraparte);
    if (!calificacion) return;
    setOcupado(id);
    try {
      const res = await api(`/api/tratos/${id}/calificacion`, conJSON("POST", calificacion));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "¡Gracias por calificar!" : "No se pudo guardar la calificación."), !res.ok);
      setVersion((v) => v + 1);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setOcupado(null);
    }
  }

  async function cambiarEstado(t: Trato, estado: string) {
    const id = Number(t.id);
    const cuerpo: { estado: string; motivo?: string } = { estado };
    if (estado === "Cancelado") {
      const [titulo, aceptar] = !esSolicitud(t)
        ? ["¿Cancelar este trato?", "Cancelar trato"]
        : t.soyProveedor
          ? ["¿Rechazar esta solicitud?", "Rechazar"]
          : ["¿Retirar tu solicitud?", "Retirar solicitud"];
      const motivo = await pedirTexto({
        titulo,
        texto: `«${loteDelTrato(t.descripcion)}». No se puede deshacer y le avisaremos a ${t.contraparte}.`,
        etiqueta: "Motivo (opcional)",
        largo: 200,
        aceptar,
        cancelar: "Volver",
        peligro: true,
      });
      if (motivo === null) return;
      cuerpo.motivo = motivo;
    } else if (estado === "Completado") {
      const lote = loteDelTrato(t.descripcion);
      const seguir = await confirmar(
        t.confirmacion
          ? {
              titulo: "¿Confirmas que ya se entregó y se pagó?",
              texto: `El trato «${lote}» queda completado y ya no se podrá cambiar. Después podrás calificar a ${t.contraparte}.`,
              aceptar: "Sí, confirmar",
            }
          : {
              titulo: "¿Ya se entregó y se pagó?",
              texto: `Le pediremos a ${t.contraparte} que confirme que el trato «${lote}» está completado. Si no responde en ${DIAS_CONFIRMAR} días, se completa solo.`,
              aceptar: "Sí, marcar completado",
            }
      );
      if (!seguir) return;
    }
    setOcupado(id);
    try {
      const res = await api(`/api/tratos/${id}/estado`, conJSON("PUT", cuerpo));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "Trato actualizado." : "No se pudo actualizar el trato."), !res.ok);
      // Sello: "Completado" si era la confirmación de la otra parte, "Marcado" si espera que confirme
      if (res.ok && estado === "Completado") estampar(t.confirmacion ? "Completado" : "Marcado");
      // Cancelar o aceptar una compra cambia los totales de "Mi actividad": se recarga todo
      if (res.ok && (estado === "Cancelado" || esSolicitud(t))) alCambiarTotales();
      setVersion((v) => v + 1);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setOcupado(null);
    }
  }

  // La otra parte lo marcó como completado, pero todavía falta algo
  async function faltaAlgo(t: Trato) {
    const id = Number(t.id);
    const motivo = await pedirTexto({
      titulo: "¿Qué falta?",
      texto: `Le diremos a ${t.contraparte} por el chat qué falta en «${loteDelTrato(t.descripcion)}». El trato sigue abierto.`,
      etiqueta: "Qué falta (lo verá la otra parte)",
      largo: LARGO_FALTA.maximo,
      minimo: LARGO_FALTA.minimo,
      aceptar: "Avisar",
      cancelar: "Volver",
    });
    if (motivo === null) return;
    setOcupado(id);
    try {
      const res = await api(`/api/tratos/${id}/falta-algo`, conJSON("POST", { motivo }));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "Le avisamos." : "No se pudo avisar."), !res.ok);
      setVersion((v) => v + 1);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setOcupado(null);
    }
  }

  async function responder(t: Trato, accion: "aceptar" | "rechazar" | "contraofertar") {
    const id = Number(t.id);
    const cuerpo: { accion: string; precio?: number } = { accion };
    const p = t.propuesta!;
    if (accion === "aceptar") {
      const total = t.cantidad ? ` (total ${dinero(totalCompra(p.precio, t.cantidad))})` : "";
      const seguir = await confirmar({
        titulo: `¿Aceptar ${dinero(p.precio)} c/u?`,
        texto: `«${loteDelTrato(t.descripcion)}»${total}. El trato queda en proceso y acuerdan el pago y la entrega por el chat.`,
        aceptar: "Aceptar precio",
      });
      if (!seguir) return;
    } else if (accion === "contraofertar") {
      const lista = Number(t.precioUnitario);
      const texto = await pedirTexto({
        titulo: "Proponer otro precio por unidad",
        texto: `Te proponen ${dinero(p.precio)} c/u; el de la publicación es ${dinero(lista)}. Esta sería la propuesta ${p.rondas + 1} de ${MAX_RONDAS}.`,
        etiqueta: "Tu precio por unidad (C$)",
        largo: 12,
        unaLinea: true,
        aceptar: "Enviar propuesta",
        cancelar: "Volver",
      });
      if (texto === null) return;
      const leido = leerPrecioPropuesto(texto, lista);
      if ("error" in leido) return avisar(leido.error, true);
      cuerpo.precio = leido.precio;
    }
    setOcupado(id);
    try {
      const res = await api(`/api/tratos/${id}/propuesta`, conJSON("PUT", cuerpo));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "Listo." : "No se pudo responder la propuesta."), !res.ok);
      if (res.ok && accion === "aceptar") alCambiarTotales();
      setVersion((v) => v + 1);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    } finally {
      setOcupado(null);
    }
  }

  if (!datos || !datos.datos.length) return null;

  return (
    <div className="mis-tratos" id="misTratos">
      <h3>
        <i className="ti ti-receipt" aria-hidden="true" />{" "}
        <span id="tituloMisTratos">{rol === "proveedor" ? "Mis ventas" : "Mis compras"}</span>
      </h3>
      <p className="nota-tratos" style={{ fontSize: 12, color: "#e3cfc4", margin: "-4px 0 8px" }}>
        Marca cómo va cada trato: la otra parte recibe un aviso en el chat.
      </p>
      <div id="listaMisTratos">
        {datos.datos.map((t) => {
          const estado = ESTADOS[t.estado] || { texto: t.estado, icono: "ti-info-circle", clase: "pendiente" };
          const acciones = accionesDe(t);
          const id = Number(t.id);
          const mia = Number(t.miCalificacion) || 0;
          const suya = Number(t.suCalificacion) || 0;
          const bloqueado = ocupado === id;
          return (
            <div className={`trato ${acciones.length ? "" : "cerrado"}`} data-trato={id} key={id}>
              <div className="trato-info">
                <strong>{loteDelTrato(t.descripcion)}</strong>
                <span>
                  {t.soyProveedor ? "Comprador" : "Proveedor"}:{" "}
                  <Link className="enlace-perfil" href={`/perfil-publico?id=${Number(t.contraparteId)}`} title="Ver su perfil público">
                    {t.contraparte}
                  </Link>{" "}
                  · {haceCuanto(t.fecha)}
                </span>
                <span className="trato-origen">
                  {t.origen === "Subasta" ? "Subasta" : t.origen === "Cotizacion" ? "Pedido de cotización" : "Compra directa"}
                  {t.cantidad ? ` · Cantidad: ${textoCantidad(t.cantidad, t.unidad)}` : ""}
                </span>
                {/* Negociar el precio: quien no hizo la última propuesta la responde */}
                {t.propuesta && esSolicitud(t) && (
                  <span className="trato-propuesta" data-propuesta={id}>
                    <i className="ti ti-arrows-exchange" aria-hidden="true" />{" "}
                    {t.propuesta.deMi
                      ? `Propusiste ${dinero(t.propuesta.precio)} c/u: esperando respuesta`
                      : `${t.soyProveedor ? "Propone" : "Te propone"} ${dinero(t.propuesta.precio)} c/u en vez de ${dinero(Number(t.precioUnitario))}`}{" "}
                    ({textoRonda(t.propuesta.rondas)})
                  </span>
                )}
                {t.confirmacion && (
                  <span className="trato-confirmacion" data-confirmacion={id}>
                    <i className="ti ti-clock-check" aria-hidden="true" />{" "}
                    {t.confirmacion.pedidaPorMi
                      ? `Esperando que ${t.contraparte} confirme · se completa solo el ${dia(t.confirmacion.seCompletaEl)}`
                      : `${t.contraparte} lo marcó como completado: confírmalo o avisa si falta algo (se completa solo el ${dia(t.confirmacion.seCompletaEl)})`}
                  </span>
                )}
              </div>
              <div className="trato-lado">
                <span className={`estado-trato ${estado.clase}`}>
                  <i className={`ti ${estado.icono}`} aria-hidden="true" /> {estado.texto}
                </span>
                <span className="trato-monto">{dinero(t.monto)}</span>
              </div>
              <div className="trato-acciones">
                <Link href={`/chat?contacto=${Number(t.contraparteId)}`}>
                  <i className="ti ti-message-circle" aria-hidden="true" /> {acciones.length ? "Coordinar" : "Chat"}
                </Link>
                {/* El comprobante trae los datos de contacto: sale cuando el proveedor acepta */}
                {!esSolicitud(t) && (
                  <a
                    href={`/comprobante?trato=${id}`}
                    target="_blank"
                    rel="noopener"
                    title="Abrir el comprobante para imprimirlo o guardarlo como PDF"
                  >
                    <i className="ti ti-file-invoice" aria-hidden="true" /> Comprobante
                  </a>
                )}
                {t.propuesta && !t.propuesta.deMi && esSolicitud(t) && (
                  <>
                    <button type="button" className="principal" data-aceptar-precio={id} disabled={bloqueado} onClick={() => responder(t, "aceptar")}>
                      <i className="ti ti-check" aria-hidden="true" /> Aceptar precio
                    </button>
                    {t.propuesta.rondas < MAX_RONDAS && (
                      <button type="button" data-contraofertar={id} disabled={bloqueado} onClick={() => responder(t, "contraofertar")}>
                        <i className="ti ti-arrows-exchange" aria-hidden="true" /> Contraofertar
                      </button>
                    )}
                    <button type="button" data-rechazar-precio={id} disabled={bloqueado} onClick={() => responder(t, "rechazar")}>
                      <i className="ti ti-x" aria-hidden="true" /> Rechazar precio
                    </button>
                  </>
                )}
                {t.confirmacion && !t.confirmacion.pedidaPorMi && (
                  <>
                    <button type="button" className="principal" data-confirmar-completado={id} disabled={bloqueado} onClick={() => cambiarEstado(t, "Completado")}>
                      <i className="ti ti-circle-check" aria-hidden="true" /> Confirmar completado
                    </button>
                    <button type="button" data-falta-algo={id} disabled={bloqueado} onClick={() => faltaAlgo(t)}>
                      <i className="ti ti-alert-triangle" aria-hidden="true" /> Falta algo
                    </button>
                  </>
                )}
                {acciones.map((a) => (
                  <button
                    key={a.estado}
                    type="button"
                    className={a.principal ? "principal" : ""}
                    disabled={bloqueado}
                    onClick={() => cambiarEstado(t, a.estado)}
                  >
                    <i className={`ti ${a.icono}`} aria-hidden="true" /> {a.texto}
                  </button>
                ))}
                {/* Trato completado: cada parte califica a la otra una vez */}
                {t.estado === "Completado" &&
                  (mia ? (
                    <span className="trato-calificacion">
                      Tu calificación: <span className="estrellas-fijas">{estrellasFijas(mia)}</span>
                    </span>
                  ) : (
                    <button type="button" className="principal" disabled={bloqueado} onClick={() => calificar(t)}>
                      <i className="ti ti-star" aria-hidden="true" /> Calificar a {t.contraparte}
                    </button>
                  ))}
                {/* Compra directa completada: pedir lo mismo otra vez, con la misma cantidad */}
                {t.volverAPedir === "si" ? (
                  <Link
                    href={`/mercado?oferta=${Number(t.origenId)}&comprar=1${t.cantidad ? `&cantidad=${t.cantidad}` : ""}`}
                    data-volver-a-pedir={id}
                  >
                    <i className="ti ti-repeat" aria-hidden="true" /> Volver a pedir
                  </Link>
                ) : (
                  t.volverAPedir && (
                    <span className="trato-calificacion" data-volver-a-pedir={id}>
                      {NO_SE_PUEDE_PEDIR[t.volverAPedir]}
                    </span>
                  )
                )}
                {t.estado === "Completado" && suya > 0 && (
                  <span className="trato-calificacion">
                    Te calificó: <span className="estrellas-fijas">{estrellasFijas(suya)}</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="paginacion-tratos" id="paginacionMisTratos">
        {datos.paginas > 1 && (
          <>
            <button type="button" disabled={datos.pagina <= 1} onClick={() => setPagina(datos.pagina - 1)} aria-label="Tratos anteriores">
              <i className="ti ti-chevron-left" aria-hidden="true" /> Anterior
            </button>
            <span>
              {datos.pagina} de {datos.paginas} · {datos.total} trato{datos.total === 1 ? "" : "s"}
            </span>
            <button
              type="button"
              disabled={datos.pagina >= datos.paginas}
              onClick={() => setPagina(datos.pagina + 1)}
              aria-label="Tratos siguientes"
            >
              Siguiente <i className="ti ti-chevron-right" aria-hidden="true" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}
