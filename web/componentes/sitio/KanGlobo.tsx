// Kan con un globito de texto, al costado del inicio de sesión y del registro.
// La imagen es decorativa (alt vacío); el globito es texto normal. Estilos en app/estilos/acceso.module.css.
import ImagenFija from "@/componentes/ImagenFija";
import { POSES_KAN, type PoseKan } from "@/componentes/imagenes-fijas";

export default function KanGlobo({ pose, className = "", children }: { pose: PoseKan; className?: string; children: React.ReactNode }) {
  return (
    <figure className={`kan-globo ${className}`.trim()}>
      <figcaption className="kan-globo-texto">{children}</figcaption>
      <ImagenFija src={POSES_KAN[pose]} alt="" width={300} height={169} sizes="(max-width: 1000px) 150px, 300px" />
    </figure>
  );
}
