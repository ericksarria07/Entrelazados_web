// ==========================================================================
// ¿ES UN ROBOT? Vercel BotID en el nivel básico (gratis en todos los planes).
//
// El navegador resuelve una revisión invisible antes de POST /registro
// (app/unirse/_componentes/FormularioRegistro.tsx) y aquí Vercel dice si la pasó.
// Solo funciona en Vercel: en local y en el CI no se revisa. Si BotID falla o tarda,
// no se bloquea a nadie (igual que lib/limites.ts): es un freno, no un requisito.
// ==========================================================================
import { checkBotId } from "botid/server";

export const MENSAJE_ROBOT =
  "No pudimos comprobar que seas una persona. Recargá la página e intentá de nuevo; si usás un bloqueador de anuncios, apagalo para este sitio.";
const ESPERA_MS = 5000;

export async function pareceRobot(): Promise<boolean> {
  if (!process.env.VERCEL_ENV) return false;
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    const revision = await Promise.race([
      // El mismo nivel que pide el navegador: si no coinciden, BotID rechaza a todos
      checkBotId({ advancedOptions: { checkLevel: "basic" } }),
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => rechazar(new Error(`sin respuesta en ${ESPERA_MS} ms`)), ESPERA_MS);
      }),
    ]);
    return revision.isBot;
  } catch (err) {
    console.error("❌ BotID no respondió, se deja pasar el registro:", (err as Error).message);
    return false;
  } finally {
    clearTimeout(reloj);
  }
}
