// Encabezado del dashboard (lo comparten el del administrador y el de cada perfil): saludo,
// de qué es el resumen, cuándo se actualizó y las opciones (periodo, actualizar, Excel y el
// reporte completo: Reportes ya no está en la barra de secciones, se llega desde aquí).
"use client";
import Link from "next/link";

export default function Encabezado({
  nombre,
  subtitulo,
  generado,
  error,
  meses,
  cambiarMeses,
  cargando,
  actualizar,
  excel,
  hayDatos,
  exportar,
}: {
  nombre: string;
  subtitulo: string;
  generado: string | null;
  error: boolean;
  meses: string;
  cambiarMeses: (m: string) => void;
  cargando: boolean;
  actualizar: () => void;
  excel: boolean;
  hayDatos: boolean;
  exportar: () => void;
}) {
  return (
    <section className="dash-hero">
      <div className="dash-hero-inner">
        <div>
          <p className="eyebrow">Panel de control</p>
          <h1>
            Hola, <span id="saludoNombre">{nombre}</span>
          </h1>
          <p className="hero-sub">
            {subtitulo}
            <span className="hero-sep"> · </span>
            <span id="ultimaActualizacion">
              {generado
                ? `actualizado hoy a las ${new Date(generado).toLocaleTimeString("es-NI", { hour: "2-digit", minute: "2-digit" })}`
                : error
                  ? "sin datos"
                  : "cargando datos…"}
            </span>
          </p>
        </div>
        <div className="toolbar" role="toolbar" aria-label="Opciones del dashboard">
          <label htmlFor="filtroPeriodo">
            <i className="ti ti-calendar" aria-hidden="true" /> Periodo
            <select id="filtroPeriodo" value={meses} onChange={(e) => cambiarMeses(e.target.value)}>
              <option value="3">Últimos 3 meses</option>
              <option value="6">Últimos 6 meses</option>
              <option value="12">Últimos 12 meses</option>
            </select>
          </label>
          <button className="btn btn-ghost" id="btnActualizar" type="button" disabled={cargando} onClick={actualizar}>
            <i className="ti ti-refresh" aria-hidden="true" /> Actualizar
          </button>
          <button className="btn btn-excel" id="btnExportar" type="button" disabled={!hayDatos || excel} onClick={exportar}>
            <i className={`ti ${excel ? "ti-loader-2" : "ti-file-spreadsheet"}`} aria-hidden="true" /> {excel ? "Generando…" : "Exportar a Excel"}
          </button>
          <Link className="btn btn-ghost" id="btnReporteCompleto" href="/reportes">
            <i className="ti ti-report-analytics" aria-hidden="true" /> Ver reporte completo
          </Link>
        </div>
      </div>
    </section>
  );
}
