// PUT /api/cuenta/foto (multipart, campo "foto"): poner o cambiar mi foto de perfil.
// DELETE /api/cuenta/foto: quitarla. Ver lib/foto-perfil.ts.
import { cambiarFotoPerfil, quitarFotoPerfil } from "@/lib/foto-perfil";
import { json, leerFormulario, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirSesion } from "@/lib/sesion";

export const PUT = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  await limite("fotoPerfil", `u${usuario.id}`).consumir();
  const { archivos } = await leerFormulario(req, "foto");
  const foto = await cambiarFotoPerfil(usuario.id, archivos);
  return json({ success: true, foto, message: "Guardamos tu foto de perfil." });
});

export const DELETE = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  await quitarFotoPerfil(usuario.id);
  return json({ success: true, foto: null, message: "Quitamos tu foto de perfil." });
});
