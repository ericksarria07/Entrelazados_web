// GET /api/cuenta/verificacion: el estado de mi verificación con documentos (lib/verificacion.ts).
// POST /api/cuenta/verificacion (multipart, campo "documento" dos veces: primero la cédula o el
// RUC, después la selfie): mandar los documentos. Solo proveedores; las fotos son privadas.
import { archivosPrivadosDisponibles } from "@/lib/archivos-privados";
import { urlPublica } from "@/lib/config";
import { leerArchivos, revisarArchivos, validarFotos } from "@/lib/fotos";
import { ErrorHttp, json, leerFormulario, ruta } from "@/lib/http";
import { exigirSesion, type Usuario } from "@/lib/sesion";
import { enviarDocumentos, miVerificacion } from "@/lib/verificacion";

function soloProveedor(usuario: Usuario) {
  if (usuario.rol !== "proveedor") throw new ErrorHttp(403, "La verificación con documentos es solo para proveedores.");
}

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  soloProveedor(usuario);
  return json(await miVerificacion(usuario.id));
});

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  soloProveedor(usuario);
  if (!archivosPrivadosDisponibles()) throw new ErrorHttp(503, "La verificación con documentos todavía no está disponible.");
  const { archivos } = await leerFormulario(req, "documento");
  if (archivos.length !== 2) throw new ErrorHttp(400, "Manda dos fotos: tu cédula o RUC y una selfie sosteniéndola.");
  const errorArchivos = revisarArchivos(archivos);
  if (errorArchivos) throw new ErrorHttp(400, errorArchivos);
  const fotos = await leerArchivos(archivos);
  const errorFotos = validarFotos(fotos);
  if (errorFotos) throw new ErrorHttp(400, errorFotos);
  const estado = await enviarDocumentos(usuario.id, [fotos[0], fotos[1]], urlPublica(req));
  return json({ success: true, ...estado, message: "Recibimos tus documentos. Te avisamos cuando los revisemos." });
});
