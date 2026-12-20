// Primeros pasos en /inicio (parte del servidor): consulta qué le falta a la cuenta y, si falta
// algo, muestra la tarjeta. El administrador no la ve. Si la base falla, simplemente no sale.
import { connection } from "next/server";
import { registrarError } from "@/lib/errores";
import { primerosPasos } from "@/lib/primeros-pasos";
import { avance } from "@/lib/primeros-pasos-reglas";
import type { DatosSesion } from "@/lib/sesion";
import TarjetaPrimerosPasos from "./TarjetaPrimerosPasos";

async function cargar(usuario: DatosSesion) {
  try {
    return await primerosPasos(usuario.id, usuario.rol);
  } catch (err) {
    await registrarError(err, { metodo: "GET", ruta: "/inicio (primeros pasos)" });
    return null;
  }
}

export default async function PrimerosPasos({ usuario }: { usuario: DatosSesion | null }) {
  if (!usuario || usuario.esAdmin) return null;
  await connection();
  const pasos = await cargar(usuario);
  if (!pasos || avance(pasos).completo) return null;
  return <TarjetaPrimerosPasos usuarioId={usuario.id} pasos={pasos} />;
}
