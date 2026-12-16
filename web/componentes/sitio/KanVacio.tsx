// Kan (el asistente) en las pantallas vacías, de error y de carga.
// La imagen es decorativa (alt vacío): lo que importa es el texto que va debajo.
// Sin hooks: sirve en componentes de servidor y de cliente. Estilos en app/estilos/diseno-cuero.css.
import ImagenFija from "@/componentes/ImagenFija";
import { POSES_KAN, type PoseKan } from "@/componentes/imagenes-fijas";

export default function KanVacio({
  pose,
  tamano = "grande",
  className = "",
  children,
}: {
  pose: PoseKan;
  tamano?: "grande" | "chico";
  className?: string;
  children?: React.ReactNode;
}) {
  const ancho = tamano === "grande" ? 220 : 120;
  return (
    <figure className={`kan-vacio kan-vacio-${tamano} ${className}`.trim()}>
      <ImagenFija src={POSES_KAN[pose]} alt="" width={ancho} height={Math.round((ancho * 540) / 960)} sizes={`${ancho}px`} />
      {children && <figcaption>{children}</figcaption>}
    </figure>
  );
}
