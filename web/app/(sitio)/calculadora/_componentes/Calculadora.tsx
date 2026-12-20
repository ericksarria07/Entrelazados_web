"use client";
// Calculadora de materiales: el taller elige qué va a hacer (o se lo cuenta a Kan), ve cuánto
// material necesita y las publicaciones del mercado para cada uno, con el costo estimado.
// La cuenta la hace el servidor (POST /api/calculadora) con lo que el taller usa de cada material:
// la tabla trae un ejemplo, el taller lo cambia (en calzado, por zapato) y con sesión se guarda en su cuenta.
import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import KanVacio from "@/componentes/sitio/KanVacio";
import { useUsuario } from "@/componentes/sitio/ProveedorSitio";
import { dinero } from "@/lib/cliente/formatos";
import { aComoSePide, aPorPar, type ClaveMaterial, type ClaveProducto, MAX_CONSUMO, unidadComoSePide } from "@/lib/calculadora-reglas";

type ProductoTabla = { clave: string; nombre: string; porPar: boolean; consumo: Record<string, number> };
type MaterialTabla = { nombre: string; unidad: string; desperdicio: number };
type Item = { producto: string; cantidad: string };
type Opcion = {
  ofertaId: number;
  titulo: string;
  proveedorId: number;
  proveedor: string;
  departamento: string | null;
  unidad: string;
  km: number | null;
  cantidad: number | null;
  precioUnitario: number;
  porVolumen: boolean;
  subtotal: number | null;
  escalonSiguiente: { desde: number; precio: number } | null;
};
type Resultado = {
  materiales: { material: string; nombre: string; unidad: string; cantidad: number; tengo: number | null; falta: number; opciones: Opcion[] }[];
  totalEstimado: number;
  sinPrecio: string[];
  conDistancia: boolean;
  conInventario?: boolean;
};

const UNIDAD: Record<string, [string, string]> = { pie2: ["pie²", "pie²"], par: ["par", "pares"], m: ["metro", "metros"], g: ["gramo", "gramos"], unidad: ["pieza", "piezas"] };
const cuanto = (n: number, u: string) => `${n.toLocaleString("es-NI", { maximumFractionDigits: 2 })} ${UNIDAD[u]?.[n === 1 ? 0 : 1] ?? u}`;
const numero = (n: number) => n.toLocaleString("es-NI", { maximumFractionDigits: 2 });

export default function Calculadora({ productos, materiales }: { productos: ProductoTabla[]; materiales: Record<string, MaterialTabla> }) {
  const usuario = useUsuario();
  const emprendedor = (usuario?.rol ?? "").toLowerCase() === "emprendedor";
  const [items, setItems] = useState<Item[]>([{ producto: "botas", cantidad: "50" }]);
  // Lo que el taller escribió (o tenía guardado), por zapato en calzado y por pieza en lo demás
  const [consumos, setConsumos] = useState<Record<string, string>>({});
  const [guardado, setGuardado] = useState("");
  const [texto, setTexto] = useState("");
  const [entendiendo, setEntendiendo] = useState(false);
  const [aviso, setAviso] = useState("");
  const [calculando, setCalculando] = useState(false);
  const [error, setError] = useState("");
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // Lo último que se calculó (para «Ya lo fabriqué»: se descuenta exactamente eso)
  const [calculado, setCalculado] = useState<{ items: { producto: string; cantidad: number }[]; ajustes: Record<string, number> } | null>(null);
  const [descontando, setDescontando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [descontado, setDescontado] = useState("");

  const nombreDe = (clave: string) => productos.find((p) => p.clave === clave);

  // Con sesión, trae lo que el taller ya había guardado (viene por par: se muestra como se pide)
  const usuarioId = usuario?.id;
  useEffect(() => {
    if (!usuarioId) return;
    let vigente = true;
    fetch("/api/calculadora/consumos")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { ajustes?: Record<string, number> } | null) => {
        if (!vigente || !d?.ajustes) return;
        const deCuenta = Object.fromEntries(
          Object.entries(d.ajustes).map(([clave, porPar]) => {
            const [p, m] = clave.split(".") as [ClaveProducto, ClaveMaterial];
            return [clave, String(aComoSePide(p, m, porPar))];
          })
        );
        setConsumos((antes) => ({ ...deCuenta, ...antes }));
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [usuarioId]);

  const ejemplo = (p: ProductoTabla, m: string) => String(aComoSePide(p.clave as ClaveProducto, m as ClaveMaterial, p.consumo[m]));
  const valorDe = (p: ProductoTabla, m: string) => consumos[`${p.clave}.${m}`] ?? ejemplo(p, m);
  const usaEjemplo = (p: ProductoTabla) => Object.keys(p.consumo).every((m) => Number(valorDe(p, m)) === Number(ejemplo(p, m)) && valorDe(p, m) !== "");
  const cambiar = (i: number, cambio: Partial<Item>) => setItems((antes) => antes.map((it, j) => (j === i ? { ...it, ...cambio } : it)));

  async function entender(e: FormEvent) {
    e.preventDefault();
    if (!texto.trim()) return;
    setEntendiendo(true);
    setAviso("");
    try {
      const res = await fetch("/api/calculadora/interpretar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setAviso(d.message || "Kan no pudo entenderlo. Elegí los productos abajo.");
      const nuevos = (d.items as { producto: string; cantidad: number }[]).map((it) => ({ producto: it.producto, cantidad: String(it.cantidad) }));
      setItems(nuevos);
      setAviso(`Entendí: ${nuevos.map((it) => `${it.cantidad} ${nombreDe(it.producto)?.porPar ? "pares de" : ""} ${nombreDe(it.producto)?.nombre.toLowerCase()}`.replace(/\s+/g, " ")).join(", ")}. Revisalo y tocá «Calcular».`);
    } catch {
      setAviso("No se pudo hablar con Kan. Elegí los productos abajo.");
    } finally {
      setEntendiendo(false);
    }
  }

  async function calcular(e: FormEvent) {
    e.preventDefault();
    setError("");
    setGuardado("");
    // Cada consumo, por par o pieza como lo espera el servidor
    const ajustes: Record<string, number> = {};
    for (const clave of new Set(items.map((it) => it.producto))) {
      const p = nombreDe(clave);
      if (!p) continue;
      for (const m of Object.keys(p.consumo)) {
        const texto = valorDe(p, m).trim();
        const n = Number(texto);
        const tope = MAX_CONSUMO / aPorPar(p.clave as ClaveProducto, m as ClaveMaterial, 1);
        if (texto === "" || !Number.isFinite(n) || n < 0 || n > tope) {
          setError(`Escribí cuánto usás de ${materiales[m]?.nombre.toLowerCase()} en ${p.nombre.toLowerCase()} (de 0 a ${tope}; 0 si no lleva).`);
          document.getElementById(`consumo-${p.clave}-${m}`)?.focus();
          return;
        }
        ajustes[`${p.clave}.${m}`] = aPorPar(p.clave as ClaveProducto, m as ClaveMaterial, n);
      }
    }
    setCalculando(true);
    setDescontado("");
    setConfirmando(false);
    const pedido = { items: items.map((it) => ({ producto: it.producto, cantidad: Number(it.cantidad) })), ajustes };
    try {
      const res = await fetch("/api/calculadora", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pedido),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError(d.message || "No se pudo calcular. Intentá de nuevo.");
      setResultado(d as Resultado);
      setCalculado(pedido);
      if (usuario) {
        const g = await fetch("/api/calculadora/consumos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ajustes }) }).catch(() => null);
        setGuardado(g?.ok ? "Guardamos estos consumos en tu cuenta para la próxima vez." : "No se pudieron guardar tus consumos; el cálculo sí está listo.");
      }
      requestAnimationFrame(() => document.getElementById("titulo-resultado")?.focus());
    } catch {
      setError("Error de conexión con el servidor. Intentá de nuevo.");
    } finally {
      setCalculando(false);
    }
  }

  // «Ya lo fabriqué»: resta del inventario lo calculado (con el desperdicio) y vuelve a calcular
  async function descontar() {
    if (!calculado) return;
    setConfirmando(false);
    setDescontando(true);
    try {
      const res = await fetch("/api/inventario/fabricado", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(calculado) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setDescontado(d.message || "No se pudo descontar. Intentá de nuevo.");
      setDescontado("Listo: lo restamos de tu inventario.");
      const otra = await fetch("/api/calculadora", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(calculado) });
      if (otra.ok) setResultado((await otra.json()) as Resultado);
    } catch {
      setDescontado("Error de conexión con el servidor. Intentá de nuevo.");
    } finally {
      setDescontando(false);
    }
  }

  const usados = [...new Set(items.map((it) => it.producto))];

  return (
    <>
      <section className="calc-hero" aria-labelledby="titulo-calculadora">
        <KanVacio pose="respondiendo" tamano="chico" />
        <div>
          <h1 id="titulo-calculadora">Calculadora de materiales</h1>
          <p>Decinos qué vas a fabricar y te decimos cuánto cuero, suelas, hilo y herrajes necesitás, con precios reales del mercado.</p>
        </div>
      </section>

      <div className="calc-grilla">
        <section className="calc-tarjeta" aria-labelledby="titulo-pedido">
          <h2 id="titulo-pedido">¿Qué vas a hacer?</h2>

          {usuario ? (
            <form className="calc-kan" onSubmit={entender}>
              <label htmlFor="calc-texto">Contale a Kan</label>
              <div className="calc-kan-fila">
                <input
                  id="calc-texto"
                  className="form-control"
                  value={texto}
                  maxLength={300}
                  onChange={(e) => setTexto(e.target.value)}
                  placeholder="Ej. 50 pares de botas y 20 carteras"
                />
                <button type="submit" className="btn-sm" disabled={entendiendo || !texto.trim()}>
                  <i className={`ti ${entendiendo ? "ti-loader-2 giro" : "ti-sparkles"}`} aria-hidden="true" /> Entender
                </button>
              </div>
              {aviso && (
                <p className="calc-aviso" role="status">
                  {aviso}
                </p>
              )}
            </form>
          ) : (
            <p className="calc-nota">
              <Link href="/login">Iniciá sesión</Link> para contárselo a Kan con tus palabras y ver primero a los proveedores más cercanos.
            </p>
          )}

          <form onSubmit={calcular} noValidate>
            <ul className="calc-items">
              {items.map((it, i) => (
                <li key={i}>
                  <label className="calc-campo">
                    <span>Producto</span>
                    <select className="form-control" value={it.producto} onChange={(e) => cambiar(i, { producto: e.target.value })} data-item-producto={i}>
                      {productos.map((p) => (
                        <option key={p.clave} value={p.clave}>
                          {p.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="calc-campo calc-cantidad">
                    <span>{nombreDe(it.producto)?.porPar ? "Pares" : "Piezas"}</span>
                    <input
                      type="number"
                      className="form-control"
                      min={1}
                      max={5000}
                      step={1}
                      value={it.cantidad}
                      onChange={(e) => cambiar(i, { cantidad: e.target.value })}
                      data-item-cantidad={i}
                    />
                  </label>
                  {items.length > 1 && (
                    <button type="button" className="calc-quitar" onClick={() => setItems((a) => a.filter((_, j) => j !== i))} aria-label={`Quitar ${nombreDe(it.producto)?.nombre}`}>
                      <i className="ti ti-x" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {items.length < 10 && (
              <button type="button" className="calc-agregar" onClick={() => setItems((a) => [...a, { producto: "cartera", cantidad: "10" }])}>
                <i className="ti ti-plus" aria-hidden="true" /> Agregar otro producto
              </button>
            )}

            <div className="calc-ajustes" role="group" aria-labelledby="titulo-consumos">
              <h3 id="titulo-consumos">¿Cuánto material usás?</h3>
              <p>
                Ya viene con un ejemplo aproximado: cambialo por lo que usás en tu taller. El desperdicio al cortar se suma solo.{" "}
                {usuario ? "Se guarda en tu cuenta al calcular." : "Iniciá sesión para guardarlo en tu cuenta."}
              </p>
              {usados.map((clave) => {
                const p = nombreDe(clave);
                if (!p) return null;
                return (
                  <fieldset key={clave} data-consumos={clave}>
                    <legend>
                      {p.nombre}, por {p.porPar ? "zapato" : "pieza"}
                    </legend>
                    {Object.keys(p.consumo).map((m) => {
                      const u = unidadComoSePide(clave as ClaveProducto, m as ClaveMaterial);
                      return (
                        <label key={m} className="calc-ajuste">
                          <span>
                            {materiales[m]?.nombre} ({UNIDAD[u][1]})
                          </span>
                          <input
                            id={`consumo-${clave}-${m}`}
                            type="number"
                            inputMode="decimal"
                            className="form-control"
                            min={0}
                            step="any"
                            value={valorDe(p, m)}
                            onChange={(e) => setConsumos((a) => ({ ...a, [`${clave}.${m}`]: e.target.value }))}
                          />
                        </label>
                      );
                    })}
                    {!usaEjemplo(p) && (
                      <button
                        type="button"
                        className="calc-ejemplo"
                        onClick={() => setConsumos((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !k.startsWith(`${clave}.`))))}
                      >
                        <i className="ti ti-restore" aria-hidden="true" /> Volver al ejemplo
                      </button>
                    )}
                  </fieldset>
                );
              })}
            </div>

            {error && (
              <p className="error-campo general" role="alert">
                <i className="ti ti-alert-circle" aria-hidden="true" /> {error}
              </p>
            )}
            {guardado && (
              <p className="calc-nota calc-guardado" role="status">
                {guardado}
              </p>
            )}
            <button type="submit" className="btn-primary calc-calcular" disabled={calculando}>
              <i className={`ti ${calculando ? "ti-loader-2 giro" : "ti-calculator"}`} aria-hidden="true" /> {calculando ? "Calculando…" : "Calcular"}
            </button>
          </form>
        </section>

        <section className="calc-tarjeta calc-resultado" aria-labelledby="titulo-resultado" aria-live="polite">
          {!resultado ? (
            <div className="calc-vacio">
              <KanVacio pose="dudando" tamano="chico">
                Elegí lo que vas a fabricar y tocá <strong>Calcular</strong>: acá vas a ver la lista de materiales y cuánto te costaría.
              </KanVacio>
            </div>
          ) : (
            <>
              <h2 id="titulo-resultado" tabIndex={-1}>
                Necesitás aprox.
              </h2>
              <p className="calc-total">
                Costo estimado: <strong>{dinero(resultado.totalEstimado)}</strong>
                {resultado.sinPrecio.length > 0 && <span> (sin contar {resultado.sinPrecio.join(", ").toLowerCase()}: no hay publicaciones comparables)</span>}
              </p>
              <p className="calc-nota">
                {resultado.conDistancia ? "Primero los proveedores más cercanos a vos." : "Ordenado por precio. Iniciá sesión para ver primero a los más cercanos."} Los precios ya
                incluyen el descuento por cantidad cuando lo hay.
              </p>
              <ol className="calc-materiales">
                {resultado.materiales.map((m) => (
                  <li key={m.material} data-material={m.material}>
                    <div className="calc-material-cabeza">
                      <h3>{m.nombre}</h3>
                      <span className="calc-cuanto">{cuanto(m.cantidad, m.unidad)}</span>
                    </div>
                    {m.tengo !== null && (
                      <p className="calc-inventario" data-inventario-material={m.material}>
                        Tenés {cuanto(m.tengo, m.unidad)} ·{" "}
                        {m.falta > 0 ? <strong>te faltan {cuanto(m.falta, m.unidad)}</strong> : <strong>ya tenés suficiente</strong>}
                      </p>
                    )}
                    {m.falta === 0 ? null : m.opciones.length === 0 ? (
                      <p className="calc-sin">
                        Todavía nadie publica esto.{" "}
                        {emprendedor && (
                          <Link href={`/mercado?pedir=1&titulo=${encodeURIComponent(m.nombre)}&cantidad=${m.falta}&unidad=${encodeURIComponent(UNIDAD[m.unidad]?.[0] ?? "")}#tab-pedidos`}>
                            Pedí una cotización
                          </Link>
                        )}
                      </p>
                    ) : (
                      <ul className="calc-opciones">
                        {m.opciones.map((o) => (
                          <li key={o.ofertaId}>
                            <div className="calc-opcion-datos">
                              <Link href={`/publicacion/${o.ofertaId}`}>{o.titulo}</Link>
                              <span>
                                {o.proveedor}
                                {o.departamento ? ` · ${o.departamento}` : ""}
                                {o.km !== null ? ` · ${numero(o.km)} km` : ""}
                              </span>
                            </div>
                            <div className="calc-opcion-precio">
                              <span className="etiqueta-cuero">
                                {dinero(o.precioUnitario)} {o.unidad.toLowerCase().startsWith("por") ? o.unidad.toLowerCase() : `por ${o.unidad.toLowerCase()}`}
                              </span>
                              {o.porVolumen && <span className="calc-volumen">precio por cantidad</span>}
                              {o.subtotal !== null ? (
                                <strong>
                                  {numero(o.cantidad!)} × {dinero(o.precioUnitario)} = {dinero(o.subtotal)}
                                </strong>
                              ) : (
                                <span className="calc-unidad-distinta">Otra unidad: consultá cuánto rinde</span>
                              )}
                            </div>
                            {emprendedor && o.cantidad !== null && (
                              <Link className="btn-sm calc-comprar" href={`/mercado?oferta=${o.ofertaId}&comprar=1&cantidad=${o.cantidad}`}>
                                Solicitar compra
                              </Link>
                            )}
                            {emprendedor && o.escalonSiguiente && (
                              <Link className="calc-grupo" href={`/mercado?oferta=${o.ofertaId}&grupo=1`}>
                                <i className="ti ti-users-group" aria-hidden="true" /> Con otros talleres llegan a {numero(o.escalonSiguiente.desde)} y pagan{" "}
                                {dinero(o.escalonSiguiente.precio)} c/u: comprar en grupo
                              </Link>
                            )}
                            {!usuario && (
                              <Link className="btn-sm calc-comprar" href="/login">
                                Iniciá sesión para comprar
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
              {emprendedor && resultado.conInventario && (
                <div className="calc-fabricado">
                  {confirmando ? (
                    <p className="calc-confirmar" role="group" aria-label="Confirmar descuento">
                      ¿Restar de tu inventario el material de este cálculo?{" "}
                      <button type="button" className="btn-sm" onClick={descontar} autoFocus>
                        Sí, descontar
                      </button>{" "}
                      <button type="button" className="calc-ejemplo" onClick={() => setConfirmando(false)}>
                        Cancelar
                      </button>
                    </p>
                  ) : (
                    <button type="button" className="btn-sm" onClick={() => setConfirmando(true)} disabled={descontando}>
                      <i className={`ti ${descontando ? "ti-loader-2 giro" : "ti-package-export"}`} aria-hidden="true" /> Ya lo fabriqué: descontar del inventario
                    </button>
                  )}
                  <Link href="/dashboard#cardInventario">Ver mi inventario</Link>
                  {descontado && (
                    <p className="calc-nota" role="status">
                      {descontado}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </>
  );
}
