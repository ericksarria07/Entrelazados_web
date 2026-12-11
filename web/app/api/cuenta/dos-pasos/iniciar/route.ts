// POST /api/cuenta/dos-pasos/iniciar { metodo: "app" | "correo" }: primer paso para activarla.
// app → { qr, secreto, enlace } para agregar la cuenta a la app; correo → manda un código.
// El método queda pendiente 10 minutos hasta que /confirmar reciba un código correcto.
import { iniciarActivacion } from "@/lib/dos-pasos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { metodo } = await leerCuerpo(req);
  return json(await iniciarActivacion(usuario.id, metodo));
});
