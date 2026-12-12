// ==========================================================================
// PUBLICAR O EDITAR UNA OFERTA (antes mercado-publicar.js)
// - Cada foto se reduce en el navegador (máx. 1600 px, WebP o JPG) antes de subirla.
// - Asistente de IA: "Completar con IA" (/api/ia/publicacion) y "Sugerir precio" (/api/ia/precio).
// ==========================================================================
"use client";
/* eslint-disable @next/next/no-img-element -- vistas previas (blob:) y fotos ya subidas */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFocoModal } from "@/lib/cliente/foco";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";
import type { Categoria } from "@/lib/cliente/categorias";
import { MAX_ESCALONES, leerEscalones } from "@/lib/volumen-reglas";
import type { Oferta } from "./tipos";

const MAX_FOTOS = 5;
const LADO_MAXIMO = 1600;

function reducirFoto(archivo: File): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.naturalWidth * escala);
      canvas.height = Math.round(img.naturalHeight * escala);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          // Safari antiguo no genera WebP: en ese caso se usa JPG
          if (blob && blob.type === "image/webp") return resolve(blob);
          canvas.toBlob((jpg) => (jpg ? resolve(jpg) : reject(new Error("No se pudo procesar la foto"))), "image/jpeg", 0.85);
        },
        "image/webp",
        0.82
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("El archivo no es una imagen válida"));
    };
    img.src = url;
  });
}

type FotoNueva = { blob: Blob; url: string };
type FilaEscalon = { desde: string; precio: string };
const VACIO = { titulo: "", descripcion: "", precio: "", unidad: "", categoriaId: "", cantidad: "" };

export default function ModalOferta({
  editando,
  categorias,
  alCerrar,
  alGuardar,
}: {
  editando: Oferta | null;
  categorias: Categoria[];
  alCerrar: () => void;
  alGuardar: (editada: boolean) => void;
}) {
  // Se monta al abrir: arranca vacío o con los datos de la publicación que se edita
  const [form, setForm] = useState(() =>
    editando
      ? {
          titulo: editando.TituloMaterial,
          descripcion: editando.Descripcion || "",
          precio: String(parseFloat(String(editando.Precio))),
          unidad: editando.UnidadMedida,
          categoriaId: String(editando.CategoriaID),
          cantidad: editando.CantidadDisponible == null ? "" : String(editando.CantidadDisponible),
        }
      : VACIO
  );
  const [subasta, setSubasta] = useState(true); // solo al publicar
  const [escalones, setEscalones] = useState<FilaEscalon[]>(() =>
    (editando?.EscalonesPrecio ?? []).map((e) => ({ desde: String(e.desde), precio: String(e.precio) }))
  );
  const [fotos, setFotos] = useState<FotoNueva[]>([]);
  const [existentes] = useState<string[]>(() => (Array.isArray(editando?.Fotos) ? [...editando.Fotos] : []));
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const [errorFotos, setErrorFotos] = useState("");
  const [quitar, setQuitar] = useState<string[]>([]);
  const [ia, setIa] = useState<{ contenido: ReactNode; error: boolean } | null>(null);
  const [ocupado, setOcupado] = useState<"" | "guardar" | "describir" | "precio">("");
  const entradaFotos = useRef<HTMLInputElement>(null);
  const titulo = useRef<HTMLInputElement>(null);
  const precio = useRef<HTMLInputElement>(null);
  // Se monta solo cuando está abierta: el foco entra al abrir y vuelve al botón al cerrar
  const caja = useRef<HTMLDivElement>(null);
  useFocoModal(caja, true);
  const fotosRef = useRef(fotos);
  useEffect(() => {
    fotosRef.current = fotos;
  });

  useEffect(() => {
    // Si la persona ya eligió otro campo, no se le quita el foco (lo que escribe caería en el título)
    const t = setTimeout(() => {
      if (!caja.current?.contains(document.activeElement)) titulo.current?.focus();
    }, 50);
    // Al cerrar se liberan las vistas previas
    return () => {
      clearTimeout(t);
      fotosRef.current.forEach((f) => URL.revokeObjectURL(f.url));
    };
  }, []);

  const cambiar = (campo: keyof typeof VACIO) => (e: { target: { id: string; value: string } }) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    limpiar(e.target.id);
  };
  const visibles = existentes.filter((u) => !quitar.includes(u));

  async function elegirFotos(e: React.ChangeEvent<HTMLInputElement>) {
    const archivos = Array.from(e.target.files ?? []);
    e.target.value = "";
    const espacio = MAX_FOTOS - fotos.length - visibles.length;
    const problemas: string[] = [];
    if (archivos.length > espacio) {
      problemas.push(
        espacio > 0
          ? `Puedes subir como máximo ${MAX_FOTOS} fotos: se agregaron solo las primeras ${espacio}.`
          : `Ya tienes ${MAX_FOTOS} fotos, el máximo por oferta.`
      );
    }
    for (const archivo of archivos.slice(0, Math.max(0, espacio))) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(archivo.type)) {
        problemas.push(`"${archivo.name}" no es una foto JPG, PNG o WebP.`);
        continue;
      }
      try {
        const blob = await reducirFoto(archivo);
        setFotos((f) => [...f, { blob, url: URL.createObjectURL(blob) }]);
      } catch (err) {
        problemas.push(`No se pudo usar "${archivo.name}": ${(err as Error).message}.`);
      }
    }
    setErrorFotos(problemas.join(" "));
  }

  function quitarNueva(i: number) {
    setFotos((f) => {
      URL.revokeObjectURL(f[i]?.url);
      return f.filter((_, j) => j !== i);
    });
  }

  async function guardar() {
    const { titulo: t, precio: p, unidad, categoriaId } = form;
    const hayErrores = mostrar({
      ofertaTitulo: !t.trim() && "Escribe el título del material.",
      ofertaPrecio: !(parseFloat(p) > 0) && "Escribe un precio mayor que 0.",
      ofertaUnidad: !unidad.trim() && "Escribe la unidad de medida.",
      ofertaCantidad:
        form.cantidad.trim() !== "" &&
        !/^\d{1,6}([.,]\d{1,2})?$/.test(form.cantidad.trim()) &&
        "Escribe un número de 0 a 100.000, con 2 decimales como máximo, o déjalo vacío.",
      ofertaCategoria: !categoriaId && "Elige una categoría.",
      ofertaEscalones: (() => {
        const r = leerEscalones(escalones, parseFloat(p));
        return parseFloat(p) > 0 && "error" in r && r.error;
      })(),
    });
    if (hayErrores) return;
    // Los datos y las fotos viajan juntos como formulario (multipart/form-data)
    const datos = new FormData();
    if (editando && quitar.length) datos.append("fotosQuitar", JSON.stringify(quitar));
    if (!editando) datos.append("subasta", String(subasta));
    datos.append("titulo", t.trim());
    datos.append("descripcion", form.descripcion.trim());
    datos.append("precio", String(parseFloat(p)));
    datos.append("unidad", unidad.trim());
    datos.append("categoriaId", String(parseInt(categoriaId)));
    datos.append("cantidadDisponible", form.cantidad.trim());
    datos.append("escalones", JSON.stringify(escalones));
    fotos.forEach((f, i) => datos.append("fotos", f.blob, `foto-${i + 1}.${f.blob.type === "image/webp" ? "webp" : "jpg"}`));

    setOcupado("guardar");
    try {
      const res = editando
        ? await api(`/api/ofertas/${editando.OfertaID}`, { method: "PUT", body: datos })
        : await api("/api/ofertas", { method: "POST", body: datos });
      const r = (await res.json().catch(() => ({}))) as { message?: string; campo?: string };
      if (res.ok) {
        avisar(r.message || "Publicación guardada.");
        alGuardar(!!editando);
      } else mostrar({ [r.campo === "escalones" ? "ofertaEscalones" : "general"]: r.message || "No se pudo guardar la oferta." });
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Inténtalo de nuevo." });
    } finally {
      setOcupado("");
    }
  }

  // Foto para la IA: la primera nueva o, al editar, la primera que ya tenía
  async function primeraFoto(): Promise<Blob | null> {
    if (fotos.length) return fotos[0].blob;
    if (!visibles[0]) return null;
    try {
      const res = await fetch(visibles[0]);
      return res.ok ? await res.blob() : null;
    } catch {
      return null;
    }
  }

  async function completarConIA() {
    const t = form.titulo.trim();
    setOcupado("describir");
    try {
      const foto = await primeraFoto();
      if (!foto && !t) {
        setIa({ contenido: "Primero sube una foto del material o escribe el título.", error: true });
        return;
      }
      const datos = new FormData();
      if (foto) datos.append("fotos", foto, `foto.${foto.type === "image/webp" ? "webp" : foto.type === "image/png" ? "png" : "jpg"}`);
      if (t) datos.append("titulo", t);
      setIa({
        contenido: (
          <>
            <i className="ti ti-sparkles" aria-hidden="true" /> La IA está mirando tu material…
          </>
        ),
        error: false,
      });
      const res = await api("/api/ia/publicacion", { method: "POST", body: datos });
      const r = (await res.json().catch(() => ({}))) as {
        message?: string;
        titulo?: string;
        descripcion?: string;
        unidad?: string;
        categoriaId?: number;
        categoria?: string;
      };
      if (!res.ok) {
        setIa({ contenido: r.message || "La IA no pudo ayudarte esta vez.", error: true });
        return;
      }
      setForm((f) => ({
        ...f,
        titulo: r.titulo || f.titulo,
        descripcion: r.descripcion || f.descripcion,
        unidad: r.unidad || f.unidad,
        categoriaId: r.categoriaId ? String(r.categoriaId) : f.categoriaId,
      }));
      setIa({
        contenido: (
          <>
            <strong>
              <i className="ti ti-check" aria-hidden="true" /> Listo.
            </strong>{" "}
            Llené el título, la descripción, la unidad{r.categoria ? ` y la categoría (${r.categoria})` : ""}. Revísalos y cambia lo que
            haga falta antes de publicar.
          </>
        ),
        error: false,
      });
    } catch {
      setIa({ contenido: "Error al conectar con el servidor.", error: true });
    } finally {
      setOcupado("");
    }
  }

  async function sugerirPrecio() {
    if (!form.categoriaId) {
      setIa({ contenido: "Elige primero la categoría del material para comparar con publicaciones parecidas.", error: true });
      return;
    }
    setOcupado("precio");
    try {
      const res = await api(
        "/api/ia/precio",
        conJSON("POST", {
          titulo: form.titulo.trim(),
          categoriaId: Number(form.categoriaId),
          unidad: form.unidad.trim(),
          ofertaId: editando?.OfertaID ?? null,
        })
      );
      const r = (await res.json().catch(() => ({}))) as {
        message?: string;
        sugerido?: number;
        explicacion?: string;
        fuente?: string;
        muestras?: number;
        rango?: { minimo: number; maximo: number };
      };
      if (!res.ok) return setIa({ contenido: r.message || "No se pudo calcular un precio.", error: true });
      if (!r.sugerido) return setIa({ contenido: r.explicacion, error: false });
      const sugerido = Number(r.sugerido);
      setIa({
        contenido: (
          <>
            <strong>
              <i className="ti ti-coin" aria-hidden="true" /> Precio sugerido: C$ {sugerido.toFixed(2)}
            </strong>
            {r.fuente === "ia" && (
              <span className="badge badge-mat" style={{ marginLeft: 4 }}>
                IA
              </span>
            )}
            <br />
            {r.explicacion}
            {r.rango && (
              <>
                <br />
                <small>
                  Rango en la plataforma: C$ {r.rango.minimo.toFixed(2)} – C$ {r.rango.maximo.toFixed(2)} ({r.muestras} precio
                  {r.muestras === 1 ? "" : "s"})
                </small>
              </>
            )}
            <br />
            <button
              type="button"
              className="btn-sm cta"
              onClick={() => {
                setForm((f) => ({ ...f, precio: String(sugerido) }));
                precio.current?.focus();
              }}
            >
              Usar C$ {sugerido.toFixed(2)}
            </button>
          </>
        ),
        error: false,
      });
    } catch {
      setIa({ contenido: "Error al conectar con el servidor.", error: true });
    } finally {
      setOcupado("");
    }
  }

  return (
    <div
      id="modalOferta"
      ref={caja}
      className="modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encabezadoModalOferta"
      style={{ display: "block" }}
      onKeyDown={(e) => e.key === "Escape" && alCerrar()}
    >
      <div className="modal-content">
        <button type="button" className="close-btn" onClick={alCerrar} aria-label="Cerrar" style={{ border: "none", background: "none" }}>
          &times;
        </button>
        <h3
          id="encabezadoModalOferta"
          style={{ marginBottom: 18, color: "var(--color-secundario)", display: "flex", alignItems: "center", gap: 8 }}
        >
          <i className="ti ti-package" style={{ color: "var(--color-principal)" }} aria-hidden="true" />{" "}
          <span id="tituloModalOferta">{editando ? "Editar publicación" : "Publicar Oferta Directa"}</span>
        </h3>

        <div className="caja-ia">
          <div className="titulo-ia">
            <i className="ti ti-sparkles" aria-hidden="true" /> Asistente de IA
          </div>
          <p>
            Sube una foto (o escribe el título) y la IA propone el título, la descripción, la categoría y la unidad. También te sugiere
            un precio comparando con publicaciones parecidas. Revisa siempre lo que propone.
          </p>
          <div className="botones-ia">
            <button type="button" className="btn-sm" id="btnIaDescribir" disabled={!!ocupado} onClick={completarConIA}>
              <i className={`ti ${ocupado === "describir" ? "ti-loader-2" : "ti-wand"}`} aria-hidden="true" />{" "}
              {ocupado === "describir" ? "Analizando…" : "Completar con IA"}
            </button>
            <button type="button" className="btn-sm" id="btnIaPrecio" disabled={!!ocupado} onClick={sugerirPrecio}>
              <i className={`ti ${ocupado === "precio" ? "ti-loader-2" : "ti-coin"}`} aria-hidden="true" />{" "}
              {ocupado === "precio" ? "Comparando…" : "Sugerir precio"}
            </button>
          </div>
          <div className={`resultado-ia${ia?.error ? " error" : ""}`} id="resultadoIA" role="status" aria-live="polite" hidden={!ia}>
            {ia?.contenido}
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaTitulo">
            Título del Material
          </label>
          <input
            ref={titulo}
            className="form-input"
            type="text"
            id="ofertaTitulo"
            maxLength={120}
            placeholder="Ej. Lote Suelas TR Caballero"
            value={form.titulo}
            onChange={cambiar("titulo")}
            {...atributos("ofertaTitulo")}
          />
          <ErrorCampo id="ofertaTitulo" errores={errores} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaDescripcion">
            Descripción <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>(opcional)</span>
          </label>
          <textarea
            className="form-input"
            id="ofertaDescripcion"
            maxLength={1000}
            placeholder="Color, grosor, acabado, para qué sirve..."
            aria-describedby="contadorDescripcion"
            value={form.descripcion}
            onChange={cambiar("descripcion")}
          />
          <div className="contador" id="contadorDescripcion">
            {form.descripcion.length} / 1000
          </div>
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaPrecio">
            Precio (C$)
          </label>
          <input
            ref={precio}
            className="form-input"
            type="number"
            id="ofertaPrecio"
            min="0.01"
            step="0.01"
            placeholder="Ej. 450"
            value={form.precio}
            onChange={cambiar("precio")}
            {...atributos("ofertaPrecio")}
          />
          <ErrorCampo id="ofertaPrecio" errores={errores} />
        </div>

        <fieldset
          className="form-group escalones"
          id="ofertaEscalones"
          tabIndex={-1}
          aria-describedby={errores.ofertaEscalones ? "ofertaEscalones-error ofertaEscalonesAyuda" : "ofertaEscalonesAyuda"}
        >
          <legend className="form-label">Precio por cantidad (opcional)</legend>
          <p className="ayuda-form" id="ofertaEscalonesAyuda">
            Más barato al comprar más: hasta {MAX_ESCALONES} precios, cada uno menor que el normal y que el de una cantidad menor.
          </p>
          {escalones.map((e, i) => (
            <div className="escalon-fila" key={i}>
              <span aria-hidden="true">Desde</span>
              <input
                className="form-input"
                type="text"
                inputMode="decimal"
                id={`escalonDesde-${i}`}
                aria-label={`Desde cuántas unidades (precio ${i + 1})`}
                maxLength={9}
                autoComplete="off"
                placeholder="Ej. 50"
                value={e.desde}
                onChange={(ev) => {
                  const v = ev.target.value;
                  setEscalones((l) => l.map((x, j) => (j === i ? { ...x, desde: v } : x)));
                  limpiar("ofertaEscalones");
                }}
              />
              <span aria-hidden="true">C$</span>
              <input
                className="form-input"
                type="number"
                min="0.01"
                step="0.01"
                id={`escalonPrecio-${i}`}
                aria-label={`Precio por unidad en C$ (precio ${i + 1})`}
                placeholder="Ej. 400"
                value={e.precio}
                onChange={(ev) => {
                  const v = ev.target.value;
                  setEscalones((l) => l.map((x, j) => (j === i ? { ...x, precio: v } : x)));
                  limpiar("ofertaEscalones");
                }}
              />
              <button
                type="button"
                className="btn-sm"
                id={`quitarEscalon-${i}`}
                aria-label={`Quitar el precio ${i + 1} por cantidad`}
                onClick={() => {
                  setEscalones((l) => l.filter((_, j) => j !== i));
                  limpiar("ofertaEscalones");
                }}
              >
                <i className="ti ti-x" aria-hidden="true" />
              </button>
            </div>
          ))}
          {escalones.length < MAX_ESCALONES && (
            <button
              type="button"
              className="btn-sm"
              id="btnAgregarEscalon"
              onClick={() => setEscalones((l) => [...l, { desde: "", precio: "" }])}
            >
              <i className="ti ti-plus" aria-hidden="true" /> Agregar precio por cantidad
            </button>
          )}
          <ErrorCampo id="ofertaEscalones" errores={errores} />
        </fieldset>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaUnidad">
            Unidad de Medida
          </label>
          <input
            className="form-input"
            type="text"
            id="ofertaUnidad"
            maxLength={30}
            placeholder="Ej. por par, por pie², por docena"
            value={form.unidad}
            onChange={cambiar("unidad")}
            {...atributos("ofertaUnidad")}
          />
          <ErrorCampo id="ofertaUnidad" errores={errores} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaCantidad">
            Cantidad disponible (opcional)
          </label>
          <input
            className="form-input"
            type="text"
            inputMode="decimal"
            id="ofertaCantidad"
            maxLength={9}
            autoComplete="off"
            placeholder="Ej. 40"
            value={form.cantidad}
            onChange={cambiar("cantidad")}
            {...atributos("ofertaCantidad")}
            {...(errores.ofertaCantidad ? {} : { "aria-describedby": "ofertaCantidadAyuda" })}
          />
          <p className="ayuda-form" id="ofertaCantidadAyuda">
            En la misma unidad de medida. Baja sola al aceptar una compra; en 0 la publicación se ve agotada.
          </p>
          <ErrorCampo id="ofertaCantidad" errores={errores} />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ofertaCategoria">
            Categoría del Material
          </label>
          <select className="form-input" id="ofertaCategoria" style={{ height: 42 }} value={form.categoriaId} onChange={cambiar("categoriaId")} {...atributos("ofertaCategoria")}>
            <option value="" disabled>
              -- Selecciona una categoría --
            </option>
            {categorias.map((c) => (
              <option key={c.CategoriaID} value={String(c.CategoriaID)}>
                {c.NombreCategoria}
              </option>
            ))}
          </select>
          <ErrorCampo id="ofertaCategoria" errores={errores} />
        </div>

        <div className="form-group">
          <span className="form-label">Fotografías del Producto</span>
          <div
            className="upload-box"
            role="button"
            tabIndex={0}
            onClick={() => entradaFotos.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                entradaFotos.current?.click();
              }
            }}
          >
            <i className="ti ti-camera-plus upload-box-icon" aria-hidden="true" />
            <div className="upload-box-text">Tomar o seleccionar fotos del material</div>
            <div className="upload-box-subtext">Hasta 5 fotos en total (JPG, PNG o WebP). Se reducen automáticamente antes de subirlas.</div>
          </div>
          <input
            ref={entradaFotos}
            type="file"
            id="inputFotos"
            accept="image/jpeg,image/png,image/webp"
            multiple
            style={{ display: "none" }}
            onChange={elegirFotos}
          />
          <p className="error-campo" role="alert">
            {errorFotos}
          </p>
          <div className="photo-preview-grid" id="previewGrid">
            {existentes.map((url, i) =>
              quitar.includes(url) ? null : (
                <div className="photo-preview-item existente" title="Foto actual" key={url}>
                  <img src={url} alt={`Foto actual ${i + 1}`} />
                  <button
                    type="button"
                    className="photo-preview-remove"
                    onClick={() => setQuitar((q) => [...q, url])}
                    title="Quitar esta foto"
                    aria-label="Quitar esta foto"
                  >
                    &times;
                  </button>
                </div>
              )
            )}
            {fotos.map((f, i) => (
              <div className="photo-preview-item" key={f.url}>
                <img src={f.url} alt={`Vista previa ${i + 1}`} />
                <button type="button" className="photo-preview-remove" onClick={() => quitarNueva(i)} aria-label="Quitar esta foto">
                  &times;
                </button>
              </div>
            ))}
          </div>
        </div>

        {!editando && (
          <label className="casilla-subasta" htmlFor="ofertaSubasta">
            <input type="checkbox" id="ofertaSubasta" checked={subasta} onChange={(e) => setSubasta(e.target.checked)} />
            <span>
              Abrir también una subasta de 7 días
              <small className="ayuda-form">Empieza con este mismo precio. Si alguien puja, la oferta se vende en la subasta.</small>
            </span>
          </label>
        )}

        <ErrorCampo id="general" errores={errores} />
        <button
          className="btn-primary"
          id="btnGuardarOferta"
          style={{ width: "100%", marginTop: 10, padding: 12 }}
          disabled={ocupado === "guardar"}
          onClick={guardar}
        >
          {ocupado === "guardar" ? (
            fotos.length ? "Subiendo fotos…" : editando ? "Guardando…" : "Publicando…"
          ) : editando ? (
            <>
              Guardar cambios <i className="ti ti-device-floppy" aria-hidden="true" />
            </>
          ) : (
            "Guardar y Publicar Oferta ↗"
          )}
        </button>
      </div>
    </div>
  );
}
