// Consumos del taller (con sesión): lo que la cuenta usa de cada material por par o pieza.
// GET -> { ajustes: { "botas.cuero": 4.6 } }. PUT { ajustes } guarda los de esos productos.
import { leerAjustes } from "@/lib/calculadora-reglas";
import { guardarConsumos, misConsumos } from "@/lib/consumos-taller";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { exigirSesion } from "@/lib/sesion";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  return json({ ajustes: await misConsumos(usuario.id) });
});

export const PUT = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  const body = await leerCuerpo(req);
  await guardarConsumos(usuario.id, leerAjustes(body.ajustes));
  return json({ ajustes: await misConsumos(usuario.id) });
});
