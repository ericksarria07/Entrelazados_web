// Sección «Bitácora» del panel de administración (lib/bitacora.ts): qué hizo cada administrador, sobre
// quién y cuándo, la más reciente primero. Se filtra por administrador, acción, usuario afectado y
// fechas, y se descarga en Excel con los mismos filtros (hasta 5000 filas).
"use client";
import { useState } from "react";
import { apiJSON } from "@/lib/cliente/api";
import { avisar } from "@/lib/cliente/avisos";
import { useCargar, type Pagina } from "@/lib/cliente/cargar";
import type { RegistroBitacora } from "@/lib/bitacora";
import { MAXIMO_EXCEL, textoDetalle } from "@/lib/bitacora-reglas";
import Paginacion from "./Paginacion";

type Respuesta = Pagina<RegistroBitacora> & { acciones: Record<string, string>; admins: { id: number; nombre: string }[] };
type Filtros = { admin: string; accion: string; usuario: string; desde: string; hasta: string };
const VACIOS: Filtros = { admin: "", accion: "", usuario: "", desde: "", hasta: "" };

const fecha = (f: string) => new Date(f).toLocaleString("es-NI", { dateStyle: "medium", timeStyle: "short" });
const objetivo = (r: RegistroBitacora) => (r.objetivoId ? `${r.objetivo} #${r.objetivoId}` : r.objetivo);
const persona = (nombre: string | null, id: number | null) => (id ? `${nombre ?? "Cuenta borrada"} (#${id})` : "—");

function consulta(f: Filtros, pagina: number, porPagina = 20) {
  const q = new URLSearchParams({ pagina: String(pagina), porPagina: String(porPagina) });
  for (const [k, v] of Object.entries(f)) if (v.trim()) q.set(k, v.trim());
  return `/api/admin/bitacora?${q}`;
}

export default function Bitacora() {
  const [filtros, setFiltros] = useState<Filtros>(VACIOS);
  const [pagina, setPagina] = useState(1);
  const [descargando, setDescargando] = useState(false);
  const usuarioValido = !filtros.usuario.trim() || /^\d+$/.test(filtros.usuario.trim());
  const { datos, error } = useCargar<Respuesta>(usuarioValido ? consulta(filtros, pagina) : null);

  function cambiar(campo: keyof Filtros, valor: string) {
    setFiltros((f) => ({ ...f, [campo]: valor }));
    setPagina(1);
  }

  async function descargar() {
    setDescargando(true);
    try {
      const todo = await apiJSON<Respuesta>(consulta(filtros, 1, MAXIMO_EXCEL));
      const { libroNuevo, agregarHoja, descargarLibro, fechaExcel, hoyTexto } = await import("@/lib/cliente/excel");
      const libro = await libroNuevo();
      const recortada = todo.total > todo.datos.length ? ` (las ${todo.datos.length} más recientes de ${todo.total})` : "";
      agregarHoja(
        libro,
        "Bitácora",
        "Bitácora de administración",
        `Generada el ${fecha(new Date().toISOString())}${recortada}`,
        [
          { clave: "fecha", titulo: "Fecha", ancho: 18, formato: "fechaHora" },
          { clave: "admin", titulo: "Administrador", ancho: 24 },
          { clave: "accion", titulo: "Acción", ancho: 34 },
          { clave: "objetivo", titulo: "Sobre", ancho: 16 },
          { clave: "usuario", titulo: "Usuario afectado", ancho: 26 },
          { clave: "detalle", titulo: "Detalle", ancho: 60 },
          { clave: "ip", titulo: "IP", ancho: 16 },
        ],
        todo.datos.map((r) => [fechaExcel(r.fecha), persona(r.admin, r.adminId), r.texto, objetivo(r), persona(r.usuario, r.usuarioId), textoDetalle(r.detalle), r.ip ?? ""]),
        null,
        { autoFiltro: true, bordes: true }
      );
      await descargarLibro(libro, `EntreLazados_Bitacora_${hoyTexto()}.xlsx`);
    } catch (e) {
      avisar((e as Error).message || "No se pudo descargar la bitácora.", true);
    } finally {
      setDescargando(false);
    }
  }

  return (
    <section className="panel-section" id="bitacora" aria-labelledby="titulo-bitacora">
      <div className="panel-header">
        <h2 className="panel-title" id="titulo-bitacora">
          <i className="ti ti-history" aria-hidden="true" /> Bitácora de administración
        </h2>
        <button type="button" className="btn-action btn-submit" id="btnBitacoraExcel" onClick={descargar} disabled={descargando || !datos?.total}>
          <i className="ti ti-file-spreadsheet" aria-hidden="true" /> {descargando ? "Preparando…" : "Descargar Excel"}
        </button>
      </div>
      <div className="barra-filtros filtros-bitacora">
        <label>
          Administrador
          <select id="bitacoraAdmin" value={filtros.admin} onChange={(e) => cambiar("admin", e.target.value)}>
            <option value="">Todos</option>
            {datos?.admins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Acción
          <select id="bitacoraAccion" value={filtros.accion} onChange={(e) => cambiar("accion", e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(datos?.acciones ?? {}).map(([k, texto]) => (
              <option key={k} value={k}>
                {texto}
              </option>
            ))}
          </select>
        </label>
        <label>
          Usuario (ID)
          <input
            id="bitacoraUsuario"
            inputMode="numeric"
            value={filtros.usuario}
            onChange={(e) => cambiar("usuario", e.target.value)}
            aria-invalid={!usuarioValido || undefined}
            aria-describedby={usuarioValido ? undefined : "bitacoraUsuario-error"}
            size={6}
          />
        </label>
        <label>
          Desde
          <input id="bitacoraDesde" type="date" value={filtros.desde} onChange={(e) => cambiar("desde", e.target.value)} />
        </label>
        <label>
          Hasta
          <input id="bitacoraHasta" type="date" value={filtros.hasta} onChange={(e) => cambiar("hasta", e.target.value)} />
        </label>
        {Object.values(filtros).some((v) => v) && (
          <button type="button" className="btn-action btn-neutro" onClick={() => {
              setFiltros(VACIOS);
              setPagina(1);
            }}>
            Quitar filtros
          </button>
        )}
      </div>
      {!usuarioValido && (
        <p id="bitacoraUsuario-error" className="error-campo" role="alert">
          Escribí solo el número de la cuenta (por ejemplo, 42).
        </p>
      )}
      {error && <p role="alert">No se pudo cargar la bitácora.</p>}
      {datos && datos.total === 0 && <p className="denuncia-vacia">No hay acciones registradas con esos filtros.</p>}
      {datos && datos.total > 0 && (
        <div className="table-responsive">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Administrador</th>
                <th>Acción</th>
                <th>Usuario afectado</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody id="tabla-bitacora-body">
              {datos.datos.map((r) => (
                <tr key={r.id} data-bitacora={r.id} data-accion={r.accion}>
                  <td>{fecha(r.fecha)}</td>
                  <td>{persona(r.admin, r.adminId)}</td>
                  <td>
                    {r.texto}
                    <small className="bitacora-objetivo">{objetivo(r)}</small>
                  </td>
                  <td>{persona(r.usuario, r.usuarioId)}</td>
                  <td className="bitacora-detalle">
                    {textoDetalle(r.detalle) || "—"}
                    {r.ip && <small className="bitacora-objetivo">IP {r.ip}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginacion datos={datos} ir={setPagina} id="paginacion-bitacora" />
    </section>
  );
}
