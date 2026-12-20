// ==========================================================================
// DASHBOARD DE UN PROVEEDOR O UN EMPRENDEDOR: solo sus datos. Cuánto compró o vendió
// (completado y en proceso), sus tratos, lo que más compra o vende, con quién, mes a mes,
// su actividad, sus tratos abiertos y la consulta del precio de cada material en el mercado.
// Los datos de toda la plataforma solo los ve el administrador (Dashboard.tsx).
// ==========================================================================
"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { useUsuario } from "@/componentes/sitio/ProveedorSitio";
import { api } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { agregarHoja, descargarLibro, FORMATO, hoyTexto, libroNuevo } from "@/lib/cliente/excel";
import { dinero, dineroCorto, entero, nombreMes, plural } from "@/lib/cliente/formatos";
import { colorVar, dibujar, ejeCategoria, ejeValor, tooltipBase, type TipoChart } from "@/lib/cliente/graficas";
import { BotonVista, Leyenda, Tabla, Vacio } from "../../_componentes/PiezasPanel";
import Encabezado from "./Encabezado";
import { datosMiActividad, type MiActividad } from "./mi-actividad";
import MisTratos from "./MisTratos";
import PublicarMaterial from "./PublicarMaterial";
import MiInventario from "./MiInventario";
import MisGrupos from "./MisGrupos";

type Resumen = {
  rol: "proveedor" | "emprendedor";
  montoCompletado: number;
  montoEnProceso: number;
  tratosCompletados: number;
  tratosEnProceso: number;
  tratosCancelados: number;
  ticketPromedio: number;
  porMes: { mes: string; completado: number; enProceso: number }[];
  categorias: { categoriaId: number | null; categoria: string; tratos: number; monto: number; precioUnitario: number | null }[];
  contrapartes: { id: number; nombre: string; eliminada: boolean; tratos: number; monto: number }[];
  publicaciones: { ofertaId: number; titulo: string; existe: boolean; tratos: number; monto: number }[];
};
type Precio = {
  categoriaId: number;
  categoria: string;
  ofertas: number;
  precioMinimo: number | null;
  precioPromedio: number | null;
  precioMaximo: number | null;
};
type Datos = { generado: string; periodoMeses: number; miActividad: MiActividad; miResumen: Resumen; precios: Precio[] };

// Los textos cambian según si la persona compra o vende
function textosDe(rol: Resumen["rol"]) {
  return rol === "proveedor"
    ? {
        subtitulo: "Resumen de tus ventas",
        completado: "Vendido",
        enProceso: "Por cobrar",
        tratos: "Ventas completadas",
        promedio: "Venta promedio",
        loQueMas: "Lo que más vendés",
        conQuien: "Tus mejores clientes",
        conQuienSub: "Quienes más te compran en el periodo",
        vacio: "Todavía no tenés ventas en este periodo. Publicá tus materiales para que te encuentren.",
        tuPrecio: "Tú vendiste en promedio a",
      }
    : {
        subtitulo: "Resumen de tus compras",
        completado: "Gastado",
        enProceso: "En proceso",
        tratos: "Compras completadas",
        promedio: "Gasto promedio por compra",
        loQueMas: "Lo que más comprás",
        conQuien: "Tus proveedores",
        conQuienSub: "A quienes más les compras en el periodo",
        vacio: "Todavía no tenés compras en este periodo. Buscá materiales en el mercado.",
        tuPrecio: "Tú pagaste en promedio",
      };
}

export default function DashboardPerfil() {
  const usuario = useUsuario();
  const [meses, setMeses] = useState("6");
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [excel, setExcel] = useState(false);
  const [tablas, setTablas] = useState({ meses: false, categorias: false });
  const [tratos, setTratos] = useState(0); // recarga "Mis tratos"
  const [tema, setTema] = useState(0);
  const [categoriaPrecio, setCategoriaPrecio] = useState("");
  const dash = useRef<HTMLDivElement>(null);
  const lienzoMeses = useRef<HTMLCanvasElement>(null);
  const lienzoCategorias = useRef<HTMLCanvasElement>(null);

  const cargar = useCallback(async (periodo: string) => {
    setCargando(true);
    try {
      const res = await api(`/api/dashboard?meses=${encodeURIComponent(periodo)}`);
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { message?: string }).message || "Error del servidor");
      setDatos(await res.json());
      setError(false);
      setTratos((v) => v + 1);
    } catch (err) {
      console.error("Error al cargar el dashboard:", err);
      setError(true);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => cargar(meses), 0);
    return () => clearTimeout(t);
  }, [cargar, meses]);

  useEffect(() => {
    const obs = new MutationObserver(() => setTema((t) => t + 1));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
    return () => obs.disconnect();
  }, []);

  // ------------------------------------------------------------------ GRÁFICAS
  useEffect(() => {
    const r = datos?.miResumen;
    if (!r) return;
    let cancelado = false;
    const hechas: TipoChart[] = [];
    const el = dash.current;
    const grid = colorVar(el, "--grid");
    const texto = colorVar(el, "--texto-2");
    const t = textosDe(r.rol);
    const poner = async (lienzo: HTMLCanvasElement | null, config: ChartConfiguration) => {
      if (!lienzo || cancelado) return;
      const g = await dibujar(lienzo, config, texto);
      if (cancelado) g.destroy();
      else hechas.push(g);
    };
    const tooltipDinero = { ...tooltipBase(), callbacks: { label: (it: { dataset: { label?: string }; raw: unknown }) => ` ${it.dataset.label}: ${dinero(Number(it.raw))}` } };

    if (r.porMes.some((m) => m.completado + m.enProceso > 0)) {
      poner(lienzoMeses.current, {
        type: "bar",
        data: {
          labels: r.porMes.map((m) => nombreMes(m.mes)),
          datasets: [
            { label: t.completado, data: r.porMes.map((m) => m.completado), backgroundColor: colorVar(el, "--serie-1"), borderRadius: 4, maxBarThickness: 28 },
            { label: t.enProceso, data: r.porMes.map((m) => m.enProceso), backgroundColor: colorVar(el, "--serie-3"), borderRadius: 4, maxBarThickness: 28 },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: { legend: { display: false }, tooltip: tooltipDinero },
          scales: { x: { ...ejeCategoria(grid), stacked: true }, y: { ...ejeValor(grid, { callback: (v: number) => dineroCorto(v) }), stacked: true } },
        },
      } as ChartConfiguration);
    }

    const cats = r.categorias.slice(0, 5);
    if (cats.length) {
      poner(lienzoCategorias.current, {
        type: "bar",
        data: {
          labels: cats.map((c) => (c.categoria.length > 26 ? c.categoria.slice(0, 25) + "…" : c.categoria)),
          datasets: [{ label: "Monto", data: cats.map((c) => c.monto), backgroundColor: colorVar(el, "--serie-1"), borderRadius: 4, borderSkipped: "start", maxBarThickness: 18 }],
        },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              ...tooltipBase(),
              callbacks: {
                title: (it) => cats[it[0].dataIndex].categoria,
                label: (it) => ` ${dinero(Number(it.raw))}`,
                afterLabel: (it) => ` ${plural(cats[it.dataIndex].tratos, "trato", "tratos")}`,
              },
            },
          },
          scales: { x: ejeValor(grid, { callback: (v: number) => dineroCorto(v) }), y: ejeCategoria(grid) },
        },
      } as ChartConfiguration);
    }

    return () => {
      cancelado = true;
      hechas.forEach((g) => g.destroy());
    };
  }, [datos, tema, tablas]);

  // ------------------------------------------------------------------ EXCEL
  async function exportarExcel() {
    const d = datos;
    if (!d) return;
    const r = d.miResumen;
    const t = textosDe(r.rol);
    setExcel(true);
    try {
      const libro = await libroNuevo();
      const generado = `EntreLazados · Generado el ${new Date(d.generado).toLocaleString("es-NI")}`;
      const opciones = { autoFiltro: true, bordes: true };
      const hoja = agregarHoja(
        libro,
        "Resumen",
        `${t.subtitulo} · EntreLazados`,
        `${usuario?.nombre || "Usuario"} · últimos ${d.periodoMeses} meses · ${generado}`,
        [
          { clave: "a", titulo: "Indicador", ancho: 44 },
          { clave: "b", titulo: "Valor", ancho: 18 },
        ],
        [
          [`${t.completado} (tratos completados)`, r.montoCompletado],
          [`${t.enProceso} (tratos en proceso)`, r.montoEnProceso],
          [t.tratos, r.tratosCompletados],
          ["Tratos en proceso", r.tratosEnProceso],
          ["Tratos cancelados", r.tratosCancelados],
          [t.promedio, r.ticketPromedio],
        ],
        null,
        opciones
      );
      [0, 1, 5].forEach((i) => (hoja.getRow(5 + i).getCell(2).numFmt = FORMATO.dinero));
      [2, 3, 4].forEach((i) => (hoja.getRow(5 + i).getCell(2).numFmt = FORMATO.entero));
      const mia = datosMiActividad(d.miActividad);
      if (mia) {
        hoja.addRow([]);
        hoja.addRow([mia.titulo]).getCell(1).font = { bold: true, size: 12, color: { argb: "FF3D170A" } };
        mia.filas.forEach(([etq, , valor]) => {
          const fila = hoja.addRow([etq, Number(valor) || 0]);
          fila.getCell(2).numFmt = /Valor|Monto/.test(etq) ? FORMATO.dinero : FORMATO.entero;
        });
      }
      agregarHoja(
        libro,
        "Por mes",
        `${t.subtitulo} mes a mes`,
        generado,
        [
          { clave: "m", titulo: "Mes", ancho: 22 },
          { clave: "c", titulo: t.completado, formato: "dinero" },
          { clave: "p", titulo: t.enProceso, formato: "dinero" },
        ],
        r.porMes.map((m) => [nombreMes(m.mes, true), m.completado, m.enProceso]),
        ["Total", r.porMes.reduce((s, m) => s + m.completado, 0), r.porMes.reduce((s, m) => s + m.enProceso, 0)],
        opciones
      );
      agregarHoja(
        libro,
        "Categorías",
        t.loQueMas,
        generado,
        [
          { clave: "c", titulo: "Categoría", ancho: 40 },
          { clave: "t", titulo: "Tratos", formato: "entero", ancho: 10 },
          { clave: "m", titulo: "Monto", formato: "dinero" },
          { clave: "p", titulo: "Precio por unidad promedio", formato: "dinero", ancho: 26 },
        ],
        r.categorias.map((c) => [c.categoria, c.tratos, c.monto, c.precioUnitario]),
        ["Total", r.categorias.reduce((s, c) => s + c.tratos, 0), r.categorias.reduce((s, c) => s + c.monto, 0), null],
        opciones
      );
      agregarHoja(
        libro,
        "Precios del mercado",
        "Precio de cada material en el mercado (publicaciones disponibles)",
        generado,
        [
          { clave: "c", titulo: "Categoría", ancho: 40 },
          { clave: "n", titulo: "Publicaciones", formato: "entero", ancho: 14 },
          { clave: "min", titulo: "Mínimo", formato: "dinero" },
          { clave: "avg", titulo: "Promedio", formato: "dinero" },
          { clave: "max", titulo: "Máximo", formato: "dinero" },
        ],
        d.precios.map((p) => [p.categoria, p.ofertas, p.precioMinimo, p.precioPromedio, p.precioMaximo]),
        null,
        opciones
      );
      const nombre = `EntreLazados_Mi_Resumen_${hoyTexto()}.xlsx`;
      await descargarLibro(libro, nombre);
      avisar(`Reporte descargado: ${nombre}`);
    } catch (err) {
      console.error("Error al exportar:", err);
      avisar("No se pudo generar el archivo de Excel. Intentalo de nuevo.", true);
    } finally {
      setExcel(false);
    }
  }

  // ------------------------------------------------------------------ PINTAR
  const d = datos;
  const r = d?.miResumen;
  const rolUsuario = (usuario?.rol || "").toLowerCase().trim() === "proveedor" ? "proveedor" : "emprendedor";
  const t = textosDe(r?.rol ?? rolUsuario);
  const mia = datosMiActividad(d?.miActividad);
  const sinTratos = !!r && r.tratosCompletados + r.tratosEnProceso === 0;
  const precioElegido = d?.precios.find((p) => String(p.categoriaId) === categoriaPrecio) ?? null;
  const miPrecio = precioElegido ? r?.categorias.find((c) => c.categoriaId === precioElegido.categoriaId)?.precioUnitario ?? null : null;
  const alternar = (clave: keyof typeof tablas) => setTablas((v) => ({ ...v, [clave]: !v[clave] }));

  return (
    <div className="dash" ref={dash}>
      <Encabezado
        nombre={usuario?.nombre || "bienvenido"}
        subtitulo={`${t.subtitulo}${d ? ` en los últimos ${d.periodoMeses} meses` : ""}`}
        generado={d?.generado ?? null}
        error={error}
        meses={meses}
        cambiarMeses={setMeses}
        cargando={cargando}
        actualizar={() => cargar(meses)}
        excel={excel}
        hayDatos={!!d}
        exportar={exportarExcel}
      />

      <main className="main-content" id="contenido-principal" tabIndex={-1}>
        <div className="alerta" id="alertaError" role="alert" hidden={!error}>
          <i className="ti ti-alert-triangle" style={{ fontSize: 20 }} aria-hidden="true" />
          <span>
            {d
              ? "No se pudo actualizar tu resumen. Se muestran los últimos datos cargados."
              : "No se pudo cargar tu resumen. Revisá tu conexión e intentalo de nuevo."}
          </span>
          <button className="btn btn-ghost" type="button" onClick={() => cargar(meses)}>
            <i className="ti ti-refresh" aria-hidden="true" /> Reintentar
          </button>
        </div>

        <div className={`cargando-capa${cargando && d ? " recargando" : ""}`} id="contenidoDashboard">
          {/* INDICADORES PRINCIPALES */}
          <section className="kpi-grid" id="kpiGrid" aria-label="Indicadores principales">
            {/* Mientras cargan van con «—»: si no, la fila aparecía de golpe y empujaba todo (CLS) */}
            {(
              [
                ["circle-check", t.completado, r ? dinero(r.montoCompletado) : "—", r ? plural(r.tratosCompletados, "trato completado", "tratos completados") : "Cargando…"],
                ["truck-delivery", t.enProceso, r ? dinero(r.montoEnProceso) : "—", r ? plural(r.tratosEnProceso, "trato en proceso", "tratos en proceso") : "Cargando…"],
                ["receipt", t.tratos, r ? entero(r.tratosCompletados) : "—", r ? plural(r.tratosCancelados, "cancelado", "cancelados") : "Cargando…"],
                ["calculator", t.promedio, r ? dinero(r.ticketPromedio) : "—", "por trato completado"],
              ] as [string, string, string, string][]
            ).map(([icono, titulo, valor, pie]) => (
                <div className="kpi" key={icono}>
                  <div className="kpi-cabecera">
                    <span>{titulo}</span>
                    <span className="kpi-icono">
                      <i className={`ti ti-${icono}`} aria-hidden="true" />
                    </span>
                  </div>
                  <div className="kpi-valor" title={valor}>
                    {valor}
                  </div>
                  <div className="kpi-pie">{pie}</div>
                </div>
              ))}
          </section>

          {/* MES A MES + LO QUE MÁS COMPRA O VENDE */}
          <div className="fila fila-1-1">
            <article className="card">
              <div className="card-cabecera">
                <div>
                  <h2>
                    <i className="ti ti-chart-bar" aria-hidden="true" /> Mes a mes
                  </h2>
                  <p className="card-sub">
                    {t.completado} y {t.enProceso.toLowerCase()} por mes
                  </p>
                </div>
                <BotonVista tabla={tablas.meses} alternar={() => alternar("meses")} />
              </div>
              <Leyenda
                oculta={tablas.meses}
                series={[
                  { nombre: t.completado, color: "var(--serie-1)" },
                  { nombre: t.enProceso, color: "var(--serie-3)" },
                ]}
              />
              <div className="grafica grafica-media" hidden={tablas.meses}>
                {r && sinTratos ? (
                  <Vacio icono="chart-bar-off" texto={t.vacio} />
                ) : (
                  <canvas ref={lienzoMeses} id="graficaMeses" aria-label={`Gráfica de ${t.subtitulo.toLowerCase()} por mes`} role="img" />
                )}
              </div>
              <div className="tabla-wrap" hidden={!tablas.meses}>
                {r && (
                  <Tabla
                    columnas={[{ titulo: "Mes" }, { titulo: t.completado, num: true }, { titulo: t.enProceso, num: true }]}
                    filas={r.porMes.map((m) => [nombreMes(m.mes, true), dinero(m.completado), dinero(m.enProceso)])}
                  />
                )}
              </div>
            </article>

            <article className="card" id="cardLoQueMas">
              <div className="card-cabecera">
                <div>
                  <h2>
                    <i className="ti ti-category" aria-hidden="true" /> {t.loQueMas}
                  </h2>
                  <p className="card-sub">Las categorías con más monto en el periodo</p>
                </div>
                <BotonVista tabla={tablas.categorias} alternar={() => alternar("categorias")} />
              </div>
              <div
                className="grafica grafica-media"
                hidden={tablas.categorias}
                style={r?.categorias.length ? { height: Math.max(180, Math.min(5, r.categorias.length) * 36 + 50) } : undefined}
              >
                {r && !r.categorias.length ? (
                  <Vacio icono="category-2" texto={t.vacio} />
                ) : (
                  <canvas ref={lienzoCategorias} id="graficaCategorias" aria-label={`Gráfica de ${t.loQueMas.toLowerCase()}`} role="img" />
                )}
              </div>
              <div className="tabla-wrap" hidden={!tablas.categorias}>
                {r && (
                  <Tabla
                    columnas={[{ titulo: "Categoría" }, { titulo: "Tratos", num: true }, { titulo: "Monto", num: true }]}
                    filas={r.categorias.slice(0, 5).map((c) => [c.categoria, entero(c.tratos), dinero(c.monto)])}
                  />
                )}
              </div>
              {r?.rol === "proveedor" && r.publicaciones.length > 0 && (
                <>
                  <h3 className="subtitulo-card">Tus publicaciones más vendidas</h3>
                  <ol className="lista-top" id="publicacionesTop">
                    {r.publicaciones.map((p) => (
                      <li key={p.ofertaId}>
                        {p.existe ? <Link href={`/publicacion/${p.ofertaId}`}>{p.titulo}</Link> : <span>{p.titulo}</span>}
                        <span className="secundario">
                          {plural(p.tratos, "venta", "ventas")} · {dinero(p.monto)}
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </article>
          </div>

          {/* CON QUIÉN + CONSULTAR PRECIOS */}
          <div className="fila fila-1-1">
            <article className="card" id="cardContrapartes">
              <div className="card-cabecera">
                <div>
                  <h2>
                    <i className="ti ti-users" aria-hidden="true" /> {t.conQuien}
                  </h2>
                  <p className="card-sub">{t.conQuienSub}</p>
                </div>
              </div>
              {r && !r.contrapartes.length ? (
                <Vacio icono="users" texto={t.vacio} />
              ) : (
                <ol className="lista-top">
                  {r?.contrapartes.map((c) => (
                    <li key={c.id}>
                      {c.eliminada ? <span>{c.nombre}</span> : <Link href={`/perfil-publico?id=${c.id}`}>{c.nombre}</Link>}
                      <span className="secundario">
                        {plural(c.tratos, "trato", "tratos")} · {dinero(c.monto)}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </article>

            <article className="card" id="cardPrecios">
              <div className="card-cabecera">
                <div>
                  <h2>
                    <i className="ti ti-tags" aria-hidden="true" /> Consultar precios
                  </h2>
                  <p className="card-sub">Precio de cada material en las publicaciones disponibles del mercado</p>
                </div>
              </div>
              <label className="consulta-precio" htmlFor="consultaCategoria">
                Material
                <select id="consultaCategoria" value={categoriaPrecio} onChange={(e) => setCategoriaPrecio(e.target.value)}>
                  <option value="">Elegí una categoría…</option>
                  {d?.precios.map((p) => (
                    <option key={p.categoriaId} value={p.categoriaId}>
                      {p.categoria}
                    </option>
                  ))}
                </select>
              </label>
              <div id="resultadoPrecio" aria-live="polite">
                {precioElegido &&
                  (precioElegido.ofertas === 0 ? (
                    <Vacio icono="tag-off" texto="Por ahora no hay publicaciones disponibles de este material." />
                  ) : (
                    <>
                      <dl className="precios-consulta">
                        <div>
                          <dt>Mínimo</dt>
                          <dd>{dinero(precioElegido.precioMinimo ?? 0)}</dd>
                        </div>
                        <div>
                          <dt>Promedio</dt>
                          <dd>
                            <strong>{dinero(precioElegido.precioPromedio ?? 0)}</strong>
                          </dd>
                        </div>
                        <div>
                          <dt>Máximo</dt>
                          <dd>{dinero(precioElegido.precioMaximo ?? 0)}</dd>
                        </div>
                      </dl>
                      <p className="card-sub">
                        Por unidad, en {plural(precioElegido.ofertas, "publicación disponible", "publicaciones disponibles")}.
                        {miPrecio != null && (
                          <>
                            {" "}
                            {t.tuPrecio} <strong>{dinero(miPrecio)}</strong> por unidad en este periodo.
                          </>
                        )}
                      </p>
                    </>
                  ))}
              </div>
              {precioElegido && (
                <Link className="enlace" href={`/mercado?categoria=${precioElegido.categoriaId}`}>
                  Ver en el mercado →
                </Link>
              )}
            </article>
          </div>

          {/* MI ACTIVIDAD + MIS TRATOS */}
          {mia && (
            <section className="mi-actividad" id="seccionMiActividad">
              <h2>
                <i className="ti ti-user-star" aria-hidden="true" /> <span id="tituloMiActividad">{mia.titulo}</span>
              </h2>
              <div className="mini-kpis" id="miActividadGrid">
                {mia.filas.map(([etq, val]) => (
                  <div className="mini-kpi" key={etq}>
                    <div className="etq">{etq}</div>
                    <div className="val">{val}</div>
                  </div>
                ))}
              </div>
              <MisTratos key={tratos} rol={d!.miActividad.rol} alCambiarTotales={() => cargar(meses)} />
            </section>
          )}

          {rolUsuario === "emprendedor" && <MiInventario />}
          {rolUsuario === "emprendedor" && <MisGrupos />}

          {/* PUBLICAR (proveedor) O ACCESOS RÁPIDOS */}
          {rolUsuario === "proveedor" ? (
            <PublicarMaterial alPublicar={() => cargar(meses)} />
          ) : (
            <article className="card" id="cardAccesos">
              <div className="card-cabecera">
                <div>
                  <h2>
                    <i className="ti ti-bolt" aria-hidden="true" /> Accesos rápidos
                  </h2>
                  <p className="card-sub">Lo que más usás en EntreLazados</p>
                </div>
              </div>
              <div className="accesos" id="listaAccesos">
                {[
                  { href: "/mercado", icono: "building-store", titulo: "Mercado y subastas", texto: "Explora materiales y puja por lotes" },
                  { href: "/chat", icono: "messages", titulo: "Mensajes", texto: "Conversa con proveedores y talleres" },
                  { href: "/perfil", icono: "id", titulo: "Mi perfil", texto: "Revisá y actualizá tus datos" },
                ].map((a) => (
                  <Link className="acceso" href={a.href} key={a.href}>
                    <i className={`ti ti-${a.icono}`} aria-hidden="true" />
                    <div>
                      <strong>{a.titulo}</strong>
                      <span>{a.texto}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </article>
          )}
        </div>
      </main>
    </div>
  );
}
