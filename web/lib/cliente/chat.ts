// Páginas de una conversación del chat: une lo que ya está en pantalla con los últimos
// mensajes que manda el servidor (api/chat/mensajes). Sin React, para poder probarlo solo.
export const MENSAJES_POR_PAGINA = 50;

// Foto: /api/chat/foto/ID (se pide con la sesión) o null
export type Mensaje = { MensajeID: number; RemitenteID: number; ContenidoTexto: string; FechaEnvio: string; EsLeido: boolean; Foto?: string | null };
export type Conversacion = { mensajes: Mensaje[]; hayAnteriores: boolean };

export const CONVERSACION_VACIA: Conversacion = { mensajes: [], hayAnteriores: false };

// Llegó la página más nueva: reemplaza su tramo y conserva los anteriores ya cargados
export function conUltimos(actual: Conversacion, pagina: Mensaje[]): Conversacion {
  const llena = pagina.length >= MENSAJES_POR_PAGINA;
  if (!actual.mensajes.length || !pagina.length) return { mensajes: pagina, hayAnteriores: llena };
  const primero = pagina[0].MensajeID;
  const ultimo = pagina[pagina.length - 1].MensajeID;
  // Llegaron tantos de golpe que esta página no toca lo que había: unirlos dejaría un hueco
  if (llena && primero > actual.mensajes[actual.mensajes.length - 1].MensajeID) return { mensajes: pagina, hayAnteriores: true };
  return {
    mensajes: [
      ...actual.mensajes.filter((m) => m.MensajeID < primero),
      ...pagina,
      // Una respuesta atrasada no borra un mensaje más nuevo que ya se veía
      ...actual.mensajes.filter((m) => m.MensajeID > ultimo),
    ],
    hayAnteriores: actual.hayAnteriores,
  };
}

// Llegó la página anterior a `antes` (el primer mensaje que se veía al pedirla)
export function conAnteriores(actual: Conversacion, pagina: Mensaje[], antes: number): Conversacion {
  if (actual.mensajes[0]?.MensajeID !== antes) return actual;
  return { mensajes: [...pagina, ...actual.mensajes], hayAnteriores: pagina.length >= MENSAJES_POR_PAGINA };
}
