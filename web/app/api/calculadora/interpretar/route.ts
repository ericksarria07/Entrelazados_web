// POST /api/calculadora/interpretar (con sesión, gasta cuota de Gemini): { texto } -> { items }.
// Kan entiende «50 pares de botas y 20 carteras»; las cantidades de material las calcula la tabla.
import { interpretarPedido } from "@/lib/asistente-ia";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirSesion } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  await limite("ia", `u${usuario.id}`).consumir();
  const body = await leerCuerpo(req);
  return json(await interpretarPedido(body.texto));
});
