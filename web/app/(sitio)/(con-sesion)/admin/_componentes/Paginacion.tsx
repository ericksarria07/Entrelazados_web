// Botones Anterior/Siguiente de las listas del panel de administración
import type { Pagina } from "@/lib/cliente/cargar";

export default function Paginacion({ datos, ir, id }: { datos: Pagina<unknown> | null; ir: (p: number) => void; id?: string }) {
  if (!datos || datos.paginas <= 1) return null;
  return (
    <div className="paginacion-admin" id={id}>
      <button type="button" disabled={datos.pagina <= 1} onClick={() => ir(datos.pagina - 1)}>
        <i className="ti ti-chevron-left" aria-hidden="true" /> Anterior
      </button>
      <span>
        Página <strong>{datos.pagina}</strong> de {datos.paginas} · {datos.total} en total
      </span>
      <button type="button" disabled={datos.pagina >= datos.paginas} onClick={() => ir(datos.pagina + 1)}>
        Siguiente <i className="ti ti-chevron-right" aria-hidden="true" />
      </button>
    </div>
  );
}
