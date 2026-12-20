// Pestaña "Pedidos" (lib/cotizaciones.ts): un emprendedor pide cotización de un material que no
// encuentra y ve las cotizaciones que recibe, de la más barata a la más cara; un proveedor ve los
// pedidos abiertos (por categoría y distancia) y manda o cambia su precio. Quien pidió elige una
// cotización (aunque haya vencido el plazo) y el trato queda en proceso en su dashboard.
"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar, confirmar, estampar } from "@/lib/cliente/avisos";
import type { Categoria } from "@/lib/cliente/categorias";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import { useFocoModal } from "@/lib/cliente/foco";
import { dinero, haceCuanto } from "@/lib/cliente/formatos";
import { textoCantidad, totalCompra } from "@/lib/compras-reglas";
import { DIAS_PEDIDO, LARGO_DESCRIPCION_PEDIDO, LARGO_NOTA } from "@/lib/cotizaciones-reglas";
import { EnlacePerfil } from "./Comunes";
import { tiempoRestante } from "./tipos";

type Cotizacion = {
  id: number;
  proveedorId: number;
  proveedor: string;
  verificado: boolean;
  precio: number;
  total: number;
  nota: string | null;
  estado: string;
  actualizada: string;
};
type Base = {
  id: number;
  titulo: string;
  descripcion: string | null;
  categoria: string;
  cantidad: number;
  unidad: string;
  precioMaximo: number | null;
  fechaLimite: string;
  creadoEn: string;
};
type MiPedido = Base & { estado: string; tratoId: number | null; cotizaciones: Cotizacion[] };
type PedidoAbierto = Base & {
  emprendedorId: number;
  emprendedor: string;
  departamento: string | null;
  cotizaciones: number;
  distanciaKm: number | null;
  distanciaAproximada: boolean | null;
  miCotizacion: { precio: number; nota: string | null } | null;
};

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  Abierto: { texto: "Abierto", clase: "abierto" },
  Cerrado: { texto: "Terminó el plazo", clase: "cerrado" },
  Cancelado: { texto: "Cancelado", clase: "cancelado" },
  Elegido: { texto: "Elegido", clase: "elegido" },
};
const OPCIONES_DIAS = [1, 3, 7, 14, 30].filter((d) => d >= DIAS_PEDIDO.minimo && d <= DIAS_PEDIDO.maximo);
const DISTANCIAS = [25, 50, 100, 200];

const Resumen = ({ p }: { p: Base }) => (
  <p className="pedido-detalle">
    {p.categoria} · {textoCantidad(p.cantidad, p.unidad)}
    {p.precioMaximo !== null && ` · hasta ${dinero(p.precioMaximo)} c/u`}
  </p>
);

export default function Pedidos({ visible, categorias, miRol }: { visible: boolean; categorias: Categoria[]; miRol: string }) {
  const esEmprendedor = miRol === "emprendedor";
  const puedeCotizar = miRol === "proveedor";
  const [mios, setMios] = useState<MiPedido[] | null>(null);
  const [abiertos, setAbiertos] = useState<PedidoAbierto[] | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const [filtro, setFiltro] = useState({ categoria: "", maxKm: "" });
  // ?pedir=1&titulo=…&cantidad=…&unidad=… (desde la calculadora de materiales): abre el pedido ya lleno
  const params = useSearchParams();
  const [pidiendo, setPidiendo] = useState(() => esEmprendedor && params.get("pedir") === "1");
  const [inicialPedido] = useState(() =>
    params.get("pedir") === "1" ? { titulo: (params.get("titulo") ?? "").slice(0, 120), cantidad: params.get("cantidad") ?? "", unidad: (params.get("unidad") ?? "").slice(0, 30) } : {}
  );
  const [cotizando, setCotizando] = useState<PedidoAbierto | null>(null);
  const recargar = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    const q = new URLSearchParams();
    if (!esEmprendedor && filtro.categoria) q.set("categoria", filtro.categoria);
    if (!esEmprendedor && filtro.maxKm) q.set("maxKm", filtro.maxKm);
    api(`/api/pedidos${q.size ? `?${q}` : ""}`)
      .then((r) => {
        if (!r.ok) throw new Error("sin datos");
        return r.json();
      })
      .then((d) => {
        if (!vivo) return;
        if (esEmprendedor) setMios(d as MiPedido[]);
        else setAbiertos(d as PedidoAbierto[]);
        setError(false);
      })
      .catch(() => vivo && setError(true));
    return () => {
      vivo = false;
    };
  }, [visible, version, esEmprendedor, filtro]);

  async function elegir(p: MiPedido, k: Cotizacion) {
    const seguir = await confirmar({
      titulo: `¿Elegir la cotización de ${k.proveedor}?`,
      texto: `«${p.titulo}»: ${dinero(k.precio)} c/u, total ${dinero(k.total)}. Se crea el trato en proceso y les avisamos a los demás que eligiste otra.`,
      aceptar: "Elegir esta",
      cancelar: "Volver",
    });
    if (!seguir) return;
    try {
      const res = await api(`/api/pedidos/${Number(p.id)}/elegir`, conJSON("POST", { cotizacionId: k.id, precioVisto: k.precio }));
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "Elegiste la cotización." : "No se pudo elegir."), !res.ok);
      if (res.ok) estampar("Elegida");
    } catch {
      avisar("Error de conexión con el servidor.", true);
    }
    recargar();
  }

  async function cancelar(p: MiPedido) {
    const seguir = await confirmar({
      titulo: "¿Cancelar este pedido?",
      texto: `«${p.titulo}». Ya no recibirás cotizaciones${p.cotizaciones.length ? " y les avisaremos a quienes cotizaron" : ""}.`,
      aceptar: "Cancelar pedido",
      cancelar: "Volver",
      peligro: true,
    });
    if (!seguir) return;
    try {
      const res = await api(`/api/pedidos/${Number(p.id)}`, { method: "DELETE" });
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      avisar(r.message || (res.ok ? "Cancelaste el pedido." : "No se pudo cancelar."), !res.ok);
    } catch {
      avisar("Error de conexión con el servidor.", true);
    }
    recargar();
  }

  return (
    <div id="tab-pedidos" className="section" style={{ display: visible ? "block" : "none" }}>
      <div className="filter-bar">
        <div className="titulo-bloque">
          <i className="ti ti-clipboard-list" style={{ color: "var(--color-principal)" }} aria-hidden="true" />{" "}
          {esEmprendedor ? "Mis pedidos de cotización" : "Pedidos de cotización abiertos"}
        </div>
        <p className="nota-bloque">
          {esEmprendedor
            ? "¿No encontrás un material? Pedilo y los proveedores de esa categoría te mandan su precio. Solo tú ves los precios."
            : "Emprendedores que buscan un material. Mandá tu precio por unidad: solo quien pidió lo ve, y lo podés cambiar mientras el pedido siga abierto."}
        </p>
        {esEmprendedor ? (
          <button type="button" className="btn-primary" id="btnPedirCotizacion" onClick={() => setPidiendo(true)}>
            <i className="ti ti-clipboard-plus" aria-hidden="true" /> Pedir cotización
          </button>
        ) : (
          <div className="form-alerta">
            <div>
              <label className="form-label" htmlFor="pedidosCategoria">
                Categoría
              </label>
              <select
                className="form-input"
                id="pedidosCategoria"
                style={{ height: 42 }}
                value={filtro.categoria}
                onChange={(e) => setFiltro((f) => ({ ...f, categoria: e.target.value }))}
              >
                <option value="">Todas</option>
                {categorias.map((c) => (
                  <option key={c.CategoriaID} value={String(c.CategoriaID)}>
                    {c.NombreCategoria}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor="pedidosDistancia">
                Distancia
              </label>
              <select
                className="form-input"
                id="pedidosDistancia"
                style={{ height: 42 }}
                value={filtro.maxKm}
                onChange={(e) => setFiltro((f) => ({ ...f, maxKm: e.target.value }))}
              >
                <option value="">Cualquiera</option>
                {DISTANCIAS.map((km) => (
                  <option key={km} value={String(km)}>
                    Hasta {km} km
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      <div id="lista-pedidos" aria-live="polite">
        {error ? (
          <p className="nota-bloque">No se pudieron cargar los pedidos.</p>
        ) : esEmprendedor ? (
          mios && !mios.length ? (
            <p className="nota-bloque">Todavía no has pedido ninguna cotización.</p>
          ) : (
            mios?.map((p) => {
              const estado = ESTADOS[p.estado] || { texto: p.estado, clase: "cerrado" };
              return (
                <article className="pedido-card" key={p.id} data-pedido={p.id}>
                  <div className="pedido-cabecera">
                    <h3>{p.titulo}</h3>
                    <span className={`estado-pedido ${estado.clase}`}>{estado.texto}</span>
                  </div>
                  <Resumen p={p} />
                  {p.descripcion && <p className="pedido-descripcion">{p.descripcion}</p>}
                  <p className="pedido-meta">
                    Pedido {haceCuanto(p.creadoEn)}
                    {p.estado === "Abierto" && ` · ${tiempoRestante(p.fechaLimite).texto}`}
                  </p>
                  <h4 className="pedido-subtitulo">
                    {p.cotizaciones.length === 0
                      ? "Todavía no hay cotizaciones"
                      : p.cotizaciones.length === 1
                        ? "1 cotización"
                        : `${p.cotizaciones.length} cotizaciones, de la más barata a la más cara`}
                  </h4>
                  {p.cotizaciones.length > 0 && (
                    <ol className="lista-cotizaciones">
                      {p.cotizaciones.map((k) => (
                        <li key={k.id} data-cotizacion={k.id} className={k.estado === "Elegida" ? "elegida" : k.estado === "NoElegida" ? "no-elegida" : undefined}>
                          <div>
                            <EnlacePerfil id={k.proveedorId} nombre={k.proveedor} />
                            {k.verificado && (
                              <span className="badge badge-verified" title="Proveedor verificado">
                                <i className="ti ti-shield-check" style={{ fontSize: 10 }} aria-hidden="true" /> Verificado
                              </span>
                            )}
                            {k.estado === "Elegida" && (
                              <span className="badge badge-elegida">
                                <i className="ti ti-check" aria-hidden="true" /> Elegida
                              </span>
                            )}
                            {k.nota && <p className="cotizacion-nota">{k.nota}</p>}
                          </div>
                          <div className="cotizacion-precio">
                            <strong>{dinero(k.precio)} c/u</strong>
                            <span>Total {dinero(k.total)}</span>
                            <Link href={`/chat?contacto=${Number(k.proveedorId)}`}>
                              <i className="ti ti-message-circle" aria-hidden="true" /> Escribirle
                            </Link>
                            {(p.estado === "Abierto" || p.estado === "Cerrado") && (
                              <button
                                type="button"
                                className="btn-primary btn-sm"
                                data-elegir={k.id}
                                aria-label={`Elegir la cotización de ${k.proveedor}`}
                                onClick={() => elegir(p, k)}
                              >
                                <i className="ti ti-check" aria-hidden="true" /> Elegir esta
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                  {p.estado === "Elegido" && p.tratoId && (
                    <div className="pedido-acciones">
                      <Link className="btn-sm" href="/dashboard#misTratos" data-ver-trato={p.tratoId}>
                        <i className="ti ti-receipt" aria-hidden="true" /> Ver el trato en mi dashboard
                      </Link>
                    </div>
                  )}
                  {p.estado === "Abierto" && (
                    <div className="pedido-acciones">
                      <button type="button" className="btn-sm btn-peligro" data-cancelar-pedido={p.id} onClick={() => cancelar(p)}>
                        <i className="ti ti-x" aria-hidden="true" /> Cancelar pedido
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )
        ) : abiertos && !abiertos.length ? (
          <p className="nota-bloque">No hay pedidos abiertos{filtro.categoria || filtro.maxKm ? " con esos filtros" : " por ahora"}.</p>
        ) : (
          abiertos?.map((p) => {
            const t = tiempoRestante(p.fechaLimite);
            return (
              <article className="pedido-card" key={p.id} data-pedido={p.id}>
                <div className="pedido-cabecera">
                  <h3>{p.titulo}</h3>
                  <span className={`estado-pedido abierto${t.pronto ? " pronto" : ""}`}>{t.texto}</span>
                </div>
                <Resumen p={p} />
                {p.descripcion && <p className="pedido-descripcion">{p.descripcion}</p>}
                <p className="pedido-meta">
                  <EnlacePerfil id={p.emprendedorId} nombre={p.emprendedor} />
                  {p.departamento && ` · ${p.departamento}`}
                  {p.distanciaKm !== null && ` · ${p.distanciaAproximada ? "≈ " : ""}${Math.round(p.distanciaKm)} km`}
                  {` · ${p.cotizaciones === 0 ? "sin cotizaciones" : p.cotizaciones === 1 ? "1 cotización" : `${p.cotizaciones} cotizaciones`}`}
                </p>
                {p.miCotizacion && (
                  <p className="mi-cotizacion" data-mi-cotizacion={p.id}>
                    <i className="ti ti-check" aria-hidden="true" /> Tu precio: {dinero(p.miCotizacion.precio)} c/u (total{" "}
                    {dinero(totalCompra(p.miCotizacion.precio, p.cantidad))})
                  </p>
                )}
                {puedeCotizar && (
                  <div className="pedido-acciones">
                    <button type="button" className="btn-primary btn-sm" data-cotizar={p.id} onClick={() => setCotizando(p)}>
                      <i className="ti ti-file-dollar" aria-hidden="true" /> {p.miCotizacion ? "Cambiar mi precio" : "Cotizar"}
                    </button>
                    <Link className="btn-sm" href={`/chat?contacto=${Number(p.emprendedorId)}`}>
                      <i className="ti ti-message-circle" aria-hidden="true" /> Preguntar
                    </Link>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>

      {pidiendo && (
        <ModalPedido
          categorias={categorias}
          inicial={inicialPedido}
          alCerrar={() => setPidiendo(false)}
          alGuardar={() => {
            setPidiendo(false);
            recargar();
          }}
        />
      )}
      {cotizando && (
        <ModalCotizar
          pedido={cotizando}
          alCerrar={() => setCotizando(null)}
          alGuardar={() => {
            setCotizando(null);
            recargar();
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- PEDIR COTIZACIÓN
const CAMPOS_PEDIDO: Record<string, string> = {
  titulo: "pedidoTitulo",
  categoriaId: "pedidoCategoria",
  cantidad: "pedidoCantidad",
  unidad: "pedidoUnidad",
  precioMaximo: "pedidoPrecioMaximo",
  dias: "pedidoDias",
  descripcion: "pedidoDescripcion",
};

function ModalPedido({
  categorias,
  inicial = {},
  alCerrar,
  alGuardar,
}: {
  categorias: Categoria[];
  inicial?: { titulo?: string; cantidad?: string; unidad?: string };
  alCerrar: () => void;
  alGuardar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  useFocoModal(caja, true);
  const [f, setF] = useState({ titulo: "", categoriaId: "", cantidad: "", unidad: "", precioMaximo: "", dias: String(DIAS_PEDIDO.porDefecto), descripcion: "", ...inicial });
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const campo = (k: keyof typeof f) => ({
    value: f[k],
    onChange: (e: { target: { value: string } }) => {
      setF((x) => ({ ...x, [k]: e.target.value }));
      limpiar(CAMPOS_PEDIDO[k]);
    },
    ...atributos(CAMPOS_PEDIDO[k]),
  });

  async function enviar() {
    const faltan = {
      pedidoTitulo: !f.titulo.trim() && "Escribí qué material necesitás.",
      pedidoCategoria: !f.categoriaId && "Elegí la categoría.",
      pedidoCantidad: !f.cantidad.trim() && "Escribí la cantidad.",
      pedidoUnidad: !f.unidad.trim() && "Escribí la unidad (por ejemplo: pie², metro, par).",
    };
    if (mostrar(faltan)) return;
    setEnviando(true);
    try {
      const res = await api("/api/pedidos", conJSON("POST", { ...f, precioMaximo: f.precioMaximo.trim() || null, dias: Number(f.dias) }));
      const r = (await res.json().catch(() => ({}))) as { message?: string; campo?: string };
      if (res.ok) {
        avisar(r.message || "Pedido enviado.");
        alGuardar();
      } else mostrar({ [(r.campo && CAMPOS_PEDIDO[r.campo]) || "general"]: r.message || "No se pudo enviar el pedido." });
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Intentalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      id="modalPedido"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoPedido"
      style={{ display: "block" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      <div className="modal-content">
        <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
          &times;
        </button>
        <h3 id="encabezadoPedido" className="pedido-modal-titulo">
          <i className="ti ti-clipboard-plus" aria-hidden="true" /> Pedir cotización
        </h3>
        <p className="ayuda-form" style={{ marginBottom: 16 }}>
          Les avisamos a los proveedores que publican en esa categoría. Ven tu nombre, tu departamento y la distancia; los precios solo los ves tú.
        </p>
        <div className="form-group">
          <label className="form-label" htmlFor="pedidoTitulo">
            ¿Qué material necesitás?
          </label>
          <input className="form-input" id="pedidoTitulo" maxLength={120} placeholder="Ej. Cuero napa negro de 1.2 mm" {...campo("titulo")} />
          <ErrorCampo id="pedidoTitulo" errores={errores} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pedidoCategoria">
            Categoría
          </label>
          <select className="form-input" id="pedidoCategoria" style={{ height: 42 }} {...campo("categoriaId")}>
            <option value="">Elegí una categoría</option>
            {categorias.map((c) => (
              <option key={c.CategoriaID} value={String(c.CategoriaID)}>
                {c.NombreCategoria}
              </option>
            ))}
          </select>
          <ErrorCampo id="pedidoCategoria" errores={errores} />
        </div>
        <div className="pedido-fila">
          <div className="form-group">
            <label className="form-label" htmlFor="pedidoCantidad">
              Cantidad
            </label>
            <input className="form-input" id="pedidoCantidad" inputMode="decimal" maxLength={10} placeholder="Ej. 40" {...campo("cantidad")} />
            <ErrorCampo id="pedidoCantidad" errores={errores} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="pedidoUnidad">
              Unidad
            </label>
            <input className="form-input" id="pedidoUnidad" maxLength={30} placeholder="Ej. pie²" {...campo("unidad")} />
            <ErrorCampo id="pedidoUnidad" errores={errores} />
          </div>
        </div>
        <div className="pedido-fila">
          <div className="form-group">
            <label className="form-label" htmlFor="pedidoPrecioMaximo">
              Precio máximo por unidad (C$, opcional)
            </label>
            <input className="form-input" id="pedidoPrecioMaximo" inputMode="decimal" maxLength={12} placeholder="Sin tope" {...campo("precioMaximo")} />
            <ErrorCampo id="pedidoPrecioMaximo" errores={errores} />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="pedidoDias">
              Recibir precios durante
            </label>
            <select className="form-input" id="pedidoDias" style={{ height: 42 }} {...campo("dias")}>
              {OPCIONES_DIAS.map((d) => (
                <option key={d} value={String(d)}>
                  {d} {d === 1 ? "día" : "días"}
                </option>
              ))}
            </select>
            <ErrorCampo id="pedidoDias" errores={errores} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pedidoDescripcion">
            Detalles (opcional)
          </label>
          <textarea
            className="form-input"
            id="pedidoDescripcion"
            rows={3}
            maxLength={LARGO_DESCRIPCION_PEDIDO}
            placeholder="Color, grosor, para cuándo lo necesitás…"
            {...campo("descripcion")}
          />
          <ErrorCampo id="pedidoDescripcion" errores={errores} />
        </div>
        <ErrorCampo id="general" errores={errores} />
        <button type="button" id="btnEnviarPedido" className="btn-primary" style={{ width: "100%", marginTop: 10, padding: 12 }} disabled={enviando} onClick={enviar}>
          {enviando ? "Enviando…" : "Enviar pedido"}
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- COTIZAR
function ModalCotizar({ pedido, alCerrar, alGuardar }: { pedido: PedidoAbierto; alCerrar: () => void; alGuardar: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  useFocoModal(caja, true);
  const [precio, setPrecio] = useState(pedido.miCotizacion ? String(pedido.miCotizacion.precio) : "");
  const [nota, setNota] = useState(pedido.miCotizacion?.nota ?? "");
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const n = Number(precio.trim().replace(",", "."));
  const total = n > 0 ? totalCompra(Math.round(n * 100) / 100, pedido.cantidad) : null;

  async function enviar() {
    if (mostrar({ cotizarPrecio: !(n > 0) && "Escribí tu precio por unidad, mayor que 0." })) return;
    if (mostrar({ cotizarPrecio: pedido.precioMaximo !== null && n > pedido.precioMaximo && `Quien pide paga como máximo ${dinero(pedido.precioMaximo)} por unidad.` })) return;
    setEnviando(true);
    try {
      const res = await api(`/api/pedidos/${Number(pedido.id)}/cotizacion`, conJSON("PUT", { precio: precio.trim(), nota }));
      const r = (await res.json().catch(() => ({}))) as { message?: string; campo?: string };
      if (res.ok) {
        avisar(r.message || "Enviamos tu cotización.");
        alGuardar();
      } else mostrar({ [r.campo === "precio" ? "cotizarPrecio" : r.campo === "nota" ? "cotizarNota" : "general"]: r.message || "No se pudo enviar." });
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Intentalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      id="modalCotizar"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoCotizar"
      style={{ display: "block" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      <div className="modal-content">
        <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
          &times;
        </button>
        <h3 id="encabezadoCotizar" className="pedido-modal-titulo">
          <i className="ti ti-file-dollar" aria-hidden="true" /> {pedido.miCotizacion ? "Cambiar mi precio" : "Cotizar"}
        </h3>
        <p className="ayuda-form" style={{ marginBottom: 16 }}>
          «{pedido.titulo}»: {textoCantidad(pedido.cantidad, pedido.unidad)}
          {pedido.precioMaximo !== null && `, hasta ${dinero(pedido.precioMaximo)} por unidad`}. Solo {pedido.emprendedor} verá tu precio.
        </p>
        <div className="form-group">
          <label className="form-label" htmlFor="cotizarPrecio">
            Tu precio por unidad (C$)
          </label>
          <input
            className="form-input"
            id="cotizarPrecio"
            inputMode="decimal"
            maxLength={12}
            value={precio}
            onChange={(e) => (setPrecio(e.target.value), limpiar("cotizarPrecio"))}
            aria-describedby="cotizarTotal"
            {...atributos("cotizarPrecio")}
          />
          <small className="ayuda-form" id="cotizarTotal" aria-live="polite">
            {total !== null ? `Total: ${dinero(total)}` : " "}
          </small>
          <ErrorCampo id="cotizarPrecio" errores={errores} />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="cotizarNota">
            Nota (opcional)
          </label>
          <textarea
            className="form-input"
            id="cotizarNota"
            rows={3}
            maxLength={LARGO_NOTA}
            placeholder="Ej. Entrego en 3 días; el envío va aparte."
            value={nota}
            onChange={(e) => (setNota(e.target.value), limpiar("cotizarNota"))}
            {...atributos("cotizarNota")}
          />
          <ErrorCampo id="cotizarNota" errores={errores} />
        </div>
        <ErrorCampo id="general" errores={errores} />
        <button type="button" id="btnEnviarCotizacion" className="btn-primary" style={{ width: "100%", marginTop: 10, padding: 12 }} disabled={enviando} onClick={enviar}>
          {enviando ? "Enviando…" : pedido.miCotizacion ? "Guardar mi precio" : "Enviar cotización"}
        </button>
      </div>
    </div>
  );
}
