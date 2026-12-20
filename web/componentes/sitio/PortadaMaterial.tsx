// Cuadro de cuero para una publicación sin foto: la textura teñida con el tono de su categoría,
// una costura fina y el ícono (estilos en app/estilos/diseno-cuero.css).
// Es decorativo: el título y la categoría ya se leen al lado.
import { visualDeCategoria } from "@/lib/categoria-visual";

export default function PortadaMaterial({ categoria, tamano = "chico" }: { categoria?: string | null; tamano?: "chico" | "grande" }) {
  const { icono, tono } = visualDeCategoria(categoria);
  return (
    <div className={`portada-material portada-material-${tamano}`} style={{ "--tono": tono } as React.CSSProperties} aria-hidden="true">
      <i className={`ti ti-${icono}`} />
      {tamano === "grande" && categoria && <span>{categoria}</span>}
    </div>
  );
}
