// GET /api/cron/cerrar-subastas: la corrida de cada hora de Vercel Schedules (vercel.json,
// "cerrar-subastas") cierra las subastas vencidas que nadie miró y borra los contadores
// vencidos de los límites, las distancias de más de 90 días y las copias de las denuncias
// revisadas hace más de 6 meses. También manda los correos de mensajes sin leer (lib/avisos-chat.ts)
// y el aviso de errores del servidor nuevos a los administradores (lib/errores.ts), y borra las fotos de las
// verificaciones revisadas hace más de 30 días (lib/verificacion.ts) y cierra los pedidos de cotización vencidos (lib/cotizaciones.ts) y levanta las suspensiones
// temporales vencidas (lib/suspension.ts) y borra la bitácora de administración de hace más de 2 años (lib/bitacora.ts)
// y completa los tratos marcados como completados hace 7 días sin respuesta de la otra parte (lib/tratos.ts)
// y borra las cuentas que no confirmaron su correo en 7 días (lib/cuentas-sin-confirmar.ts)
// y avisa a los talleres a los que les toca reponer material (lib/reposicion.ts). Es un objetivo "path" (la ruta sigue siendo pública), así que
// Vercel manda "Authorization: Bearer <CRON_SECRET>"; sin CRON_SECRET configurado, la ruta
// no responde a nadie.
import { urlPublica } from "@/lib/config";
import { avisarMensajesSinLeer } from "@/lib/avisos-chat";
import { limpiarBitacoraVieja } from "@/lib/bitacora";
import { cerrarVencidas } from "@/lib/cierre-subastas";
import { cerrarPedidosVencidos } from "@/lib/cotizaciones";
import { borrarCuentasSinConfirmar } from "@/lib/cuentas-sin-confirmar";
import { cerrarGruposVencidos } from "@/lib/grupos";
import { avisarReposicion } from "@/lib/reposicion";
import { limpiarCopiasViejas } from "@/lib/denuncias";
import { avisarErroresNuevos, limpiarErroresViejos } from "@/lib/errores";
import { limpiarRutasViejas } from "@/lib/distancias";
import { json, ruta } from "@/lib/http";
import { completarTratosSinRespuesta } from "@/lib/tratos";
import { limpiarLimitesVencidos } from "@/lib/limites";
import { levantarSuspensionesVencidas } from "@/lib/suspension";
import { limpiarDocumentosViejos } from "@/lib/verificacion";

export const GET = ruta(async (req) => {
  const secreto = (process.env.CRON_SECRET ?? "").trim();
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return json({ message: "No autorizado." }, 401);
  }
  const cerradas = await cerrarVencidas(urlPublica(req));
  const pedidosCerrados = await cerrarPedidosVencidos(urlPublica(req));
  const gruposCerrados = await cerrarGruposVencidos(urlPublica(req));
  const suspensionesLevantadas = await levantarSuspensionesVencidas(urlPublica(req));
  const limitesBorrados = await limpiarLimitesVencidos();
  const rutasBorradas = await limpiarRutasViejas();
  const copiasBorradas = await limpiarCopiasViejas();
  const avisosChat = await avisarMensajesSinLeer(urlPublica(req));
  const erroresAvisados = await avisarErroresNuevos(urlPublica(req));
  const erroresBorrados = await limpiarErroresViejos();
  const documentosBorrados = await limpiarDocumentosViejos();
  const bitacoraBorrada = await limpiarBitacoraVieja();
  const tratosCompletados = await completarTratosSinRespuesta(urlPublica(req));
  // Después de completar tratos: lo recién comprado ya está en el inventario
  const recordatoriosReposicion = await avisarReposicion(urlPublica(req));
  const cuentasSinConfirmarBorradas = await borrarCuentasSinConfirmar();
  return json({ cuentasSinConfirmarBorradas, recordatoriosReposicion, tratosCompletados, bitacoraBorrada, pedidosCerrados, gruposCerrados, suspensionesLevantadas, erroresAvisados, erroresBorrados, documentosBorrados, cerradas: cerradas.length, limitesBorrados, rutasBorradas, copiasBorradas, avisosChat: avisosChat.enviados, avisosChatSinCorreo: avisosChat.sinCorreo });
});
