// Publicar nueva materia prima desde el dashboard (proveedores): oferta y, si quiere, su subasta de 7 días
"use client";
import { useState, type FormEvent } from "react";
import { api, conJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { useCategorias } from "@/lib/cliente/categorias";
import { ErrorCampo, useErrores } from "@/lib/cliente/errores";

export default function PublicarMaterial({ alPublicar }: { alPublicar: () => void }) {
  const categorias = useCategorias();
  const [form, setForm] = useState({ titulo: "", categoriaId: "", precio: "", unidad: "" });
  const [subasta, setSubasta] = useState(true);
  const [enviando, setEnviando] = useState(false);
  const { errores, mostrar, limpiar, atributos } = useErrores();
  const cambiar = (campo: keyof typeof form) => (e: { target: { id: string; value: string } }) => {
    setForm((f) => ({ ...f, [campo]: e.target.value }));
    limpiar(e.target.id);
  };

  async function publicar(e: FormEvent) {
    e.preventDefault();
    const hayErrores = mostrar({
      pubTitulo: !form.titulo.trim() && "Escribe el título del material.",
      pubCategoria: !form.categoriaId && "Elige una categoría.",
      pubPrecio: !(parseFloat(form.precio) > 0) && "Escribe un precio mayor que 0.",
      pubUnidad: !form.unidad.trim() && "Escribe la unidad de medida.",
    });
    if (hayErrores) return;
    setEnviando(true);
    try {
      const res = await api(
        "/api/ofertas",
        conJSON("POST", {
          titulo: form.titulo.trim(),
          categoriaId: Number(form.categoriaId),
          precio: parseFloat(form.precio),
          unidad: form.unidad.trim(),
          subasta,
          fotos: [],
        })
      );
      const r = (await res.json().catch(() => ({}))) as { message?: string };
      if (res.ok) {
        avisar(r.message || "¡Material publicado con éxito!");
        setForm({ titulo: "", categoriaId: "", precio: "", unidad: "" });
        setSubasta(true);
        alPublicar();
      } else {
        mostrar({ general: r.message || "Error al publicar el material." });
      }
    } catch {
      mostrar({ general: "Error de conexión con el servidor. Inténtalo de nuevo." });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <article className="card" id="cardPublicacion">
      <div className="card-cabecera">
        <div>
          <h2>
            <i className="ti ti-package-import" aria-hidden="true" /> Publicar nueva materia prima
          </h2>
          <p className="card-sub">Queda en las ofertas directas del Mercado</p>
        </div>
      </div>
      <form id="formPublicar" onSubmit={publicar} noValidate>
        <div className="form-group">
          <label htmlFor="pubTitulo">Título del material</label>
          <input
            type="text"
            id="pubTitulo"
            className="form-control"
            placeholder="Ej. Cuero vacuno castaño"
            maxLength={150}
            required
            value={form.titulo}
            onChange={cambiar("titulo")}
            {...atributos("pubTitulo")}
          />
          <ErrorCampo id="pubTitulo" errores={errores} />
        </div>
        <div className="form-group">
          <label htmlFor="pubCategoria">Categoría</label>
          <select id="pubCategoria" className="form-control" required value={form.categoriaId} onChange={cambiar("categoriaId")} {...atributos("pubCategoria")}>
            {!categorias ? (
              <option value="">Cargando categorías…</option>
            ) : categorias.length ? (
              <>
                <option value="">Selecciona una categoría</option>
                {categorias.map((c) => (
                  <option key={c.CategoriaID} value={String(c.CategoriaID)}>
                    {c.NombreCategoria}
                  </option>
                ))}
              </>
            ) : (
              <option value="">No hay categorías disponibles</option>
            )}
          </select>
          <ErrorCampo id="pubCategoria" errores={errores} />
        </div>
        <div className="form-fila">
          <div className="form-group">
            <label htmlFor="pubPrecio">Precio (C$)</label>
            <input
              type="number"
              id="pubPrecio"
              className="form-control"
              placeholder="120"
              min="1"
              step="0.01"
              required
              value={form.precio}
              onChange={cambiar("precio")}
              {...atributos("pubPrecio")}
            />
            <ErrorCampo id="pubPrecio" errores={errores} />
          </div>
          <div className="form-group">
            <label htmlFor="pubUnidad">Unidad de medida</label>
            <input
              type="text"
              id="pubUnidad"
              className="form-control"
              placeholder="Pie² / Litro / Par"
              maxLength={30}
              required
              value={form.unidad}
              onChange={cambiar("unidad")}
              {...atributos("pubUnidad")}
            />
            <ErrorCampo id="pubUnidad" errores={errores} />
          </div>
        </div>
        <label className="casilla-subasta" htmlFor="pubSubasta">
          <input type="checkbox" id="pubSubasta" checked={subasta} onChange={(e) => setSubasta(e.target.checked)} />
          <span>Abrir también una subasta de 7 días con este precio</span>
        </label>
        <ErrorCampo id="general" errores={errores} />
        <button type="submit" className="btn btn-principal" id="btnPublicar" disabled={enviando}>
          <i className="ti ti-upload" aria-hidden="true" /> {subasta ? "Publicar oferta y subasta" : "Publicar oferta"}
        </button>
      </form>
    </article>
  );
}
