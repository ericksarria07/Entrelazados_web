// Texto del correo por mensajes sin leer (lib/avisos-chat.ts). Sin dependencias, para las pruebas unitarias.
export function correoSinLeer(mensajes: number, personas: number, base: string) {
  const deQuien = personas === 1 ? "de 1 persona" : `de ${personas} personas`;
  return {
    asunto: mensajes === 1 ? "Tenés un mensaje sin leer" : `Tenés ${mensajes} mensajes sin leer`,
    titulo: "Te escribieron en EntreLazados",
    parrafos: [
      `Tenés ${mensajes === 1 ? "1 mensaje" : `${mensajes} mensajes`} sin leer ${deQuien} en el chat.`,
      "Por tu privacidad, este correo no incluye lo que te escribieron. Ábrelo en el sitio para responder.",
      `Si no querés estos avisos, apagalos en Mi perfil: ${base}/perfil`,
    ],
    boton: { texto: "Abrir el chat", enlace: `${base}/chat` },
  };
}
