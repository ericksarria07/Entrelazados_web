// POST /api/cuenta/terminos { version }: aceptar la versión vigente de los términos y la privacidad
// con una cuenta que ya existe (las nuevas aceptan en /registro). Repetirlo no cambia la fecha.
import { obtenerPool } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { VERSION_LEGAL } from "@/lib/legal";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const { version } = await leerCuerpo(req);
  if (!version) throw new ErrorHttp(400, "Falta la versión de los términos que aceptas.");
  if (version !== VERSION_LEGAL) throw new ErrorHttp(409, "Los términos cambiaron hace un momento. Recarga la página para ver la versión nueva.");
  await obtenerPool().query(
    `UPDATE usuarios SET terminos_version = $2, terminos_aceptados_en = now()
     WHERE usuario_id = $1 AND eliminada_en IS NULL AND terminos_version IS DISTINCT FROM $2`,
    [usuario.id, VERSION_LEGAL]
  );
  return json({ success: true, message: "Guardamos tu aceptación." });
});
