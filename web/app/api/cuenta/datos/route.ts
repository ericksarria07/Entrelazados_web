// GET /api/cuenta/datos: descargar todo lo que el sitio guarda de mí, en un archivo JSON.
// Va como flujo: Vercel corta en 4.5 MB las respuestas que se mandan enteras.
import { ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { misDatos } from "@/lib/mis-datos";
import { exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  await limite("descargas", `u${usuario.id}`).consumir();
  const datos = JSON.stringify(await misDatos(usuario.id), null, 2);
  return new Response(new Blob([datos]).stream(), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="mis-datos-entrelazados.json"',
      "Cache-Control": "no-store",
    },
  });
});
