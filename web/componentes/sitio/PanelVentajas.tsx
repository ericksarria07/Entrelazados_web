// Tarjeta de cuero con costura y una lista corta de lo que se puede hacer en EntreLazados.
// Va al costado del inicio de sesión y del registro.
// Sin hooks: sirve en componentes de servidor y de cliente. Estilos en app/estilos/acceso.module.css.
export type Ventaja = { icono: string; texto: string };

export default function PanelVentajas({
  id,
  icono,
  titulo,
  ventajas,
  className = "",
}: {
  id: string;
  icono: string;
  titulo: string;
  ventajas: Ventaja[];
  className?: string;
}) {
  return (
    <aside className={`panel-ventajas ${className}`.trim()} aria-labelledby={id}>
      <div className="panel-ventajas-contenido">
        <i className={`ti ${icono} panel-ventajas-icono`} aria-hidden="true" />
        <h2 id={id}>{titulo}</h2>
        <ul>
          {ventajas.map((v) => (
            <li key={v.texto}>
              <i className={`ti ${v.icono}`} aria-hidden="true" />
              <span>{v.texto}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
