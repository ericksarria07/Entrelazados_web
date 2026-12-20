// Quién responde por el sitio. Si falta una variable RESPONSABLE_*, se ve marcado para completar.
import { responsable } from "@/lib/legal";

const Falta = ({ que }: { que: string }) => <mark>[Falta completar: {que}]</mark>;

export function CorreoContacto() {
  const { correo } = responsable();
  return correo ? <a href={`mailto:${correo}`}>{correo}</a> : <Falta que="correo de contacto" />;
}

export function DatosResponsable() {
  const { nombre, domicilio } = responsable();
  return (
    <ul>
      <li>
        <strong>Responsable:</strong> {nombre ?? <Falta que="nombre de la persona o empresa" />}
      </li>
      <li>
        <strong>Domicilio:</strong> {domicilio ?? <Falta que="domicilio" />}
      </li>
      <li>
        <strong>Correo:</strong> <CorreoContacto />
      </li>
    </ul>
  );
}
