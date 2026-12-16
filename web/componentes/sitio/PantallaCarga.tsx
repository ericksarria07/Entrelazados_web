// Lo que se ve mientras el servidor revisa la sesión (normalmente un instante).
// Kan y una costura que se cose mientras se espera.
import KanVacio from "./KanVacio";

export default function PantallaCarga() {
  return (
    <div role="status" className="carga-cuero">
      <KanVacio pose="respondiendo" tamano="chico" />
      <span className="costura-carga" aria-hidden="true" />
      Cargando…
    </div>
  );
}
