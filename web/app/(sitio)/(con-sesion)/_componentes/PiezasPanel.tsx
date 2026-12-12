// Piezas compartidas del dashboard y de los reportes: aviso de vacío, tabla de datos,
// leyenda de una gráfica y el botón para alternar entre gráfica y tabla.
import type { ReactNode } from "react";

export function Vacio({ icono, texto }: { icono: string; texto: string }) {
  return (
    <div className="vacio">
      <i className={`ti ti-${icono}`} aria-hidden="true" />
      <span>{texto}</span>
    </div>
  );
}

export function Tabla({
  columnas,
  filas,
  textoVacio = "Sin datos para mostrar.",
}: {
  columnas: { titulo: string; num?: boolean }[];
  filas: ReactNode[][];
  textoVacio?: string;
}) {
  if (!filas.length) return <Vacio icono="table-off" texto={textoVacio} />;
  return (
    <table className="tabla">
      <thead>
        <tr>
          {columnas.map((c) => (
            <th key={c.titulo} className={c.num ? "num" : ""}>
              {c.titulo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => (
          <tr key={i}>
            {columnas.map((c, j) => (
              <td key={j} className={c.num ? "num" : ""}>
                {f[j]}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const Leyenda = ({ series, oculta }: { series: { nombre: string; color: string }[]; oculta?: boolean }) => (
  <div className="leyenda" hidden={oculta}>
    {series.map((s) => (
      <span key={s.nombre}>
        <i style={{ background: s.color }} />
        {s.nombre}
      </span>
    ))}
  </div>
);

export function BotonVista({ tabla, alternar }: { tabla: boolean; alternar: () => void }) {
  return (
    <button className="btn-vista" type="button" aria-pressed={tabla} onClick={alternar}>
      <i className={`ti ${tabla ? "ti-chart-bar" : "ti-table"}`} aria-hidden="true" /> {tabla ? "Ver gráfica" : "Ver tabla"}
    </button>
  );
}
