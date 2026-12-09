// Páginas de una conversación (lib/cliente/chat.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { conAnteriores, CONVERSACION_VACIA, conUltimos, type Mensaje } from "../../lib/cliente/chat.ts";

const tramo = (desde: number, hasta: number, EsLeido = false): Mensaje[] =>
  Array.from({ length: hasta - desde + 1 }, (_, i) => ({ MensajeID: desde + i, RemitenteID: 1, ContenidoTexto: "", FechaEnvio: "", EsLeido }));
const ids = (m: Mensaje[]) => m.map((x) => x.MensajeID);

test("primera página: hay anteriores solo si vino llena", () => {
  assert.equal(conUltimos(CONVERSACION_VACIA, tramo(1, 49)).hayAnteriores, false);
  assert.equal(conUltimos(CONVERSACION_VACIA, tramo(1, 50)).hayAnteriores, true);
});

test("actualizar conserva los anteriores ya cargados y refresca el Visto", () => {
  let c = conUltimos(CONVERSACION_VACIA, tramo(71, 120));
  c = conAnteriores(c, tramo(21, 70), 71);
  assert.equal(c.hayAnteriores, true);
  c = conUltimos(c, tramo(73, 122, true));
  assert.deepEqual(ids(c.mensajes), ids(tramo(21, 122)));
  assert.equal(c.mensajes.at(-1)?.EsLeido, true);
  c = conAnteriores(c, tramo(1, 20), 21);
  assert.deepEqual([c.mensajes.length, c.hayAnteriores], [122, false]);
});

test("más de 50 de golpe: se queda con la última página, sin hueco", () => {
  const c = conUltimos(conUltimos(CONVERSACION_VACIA, tramo(1, 10)), tramo(40, 89));
  assert.deepEqual(ids(c.mensajes), ids(tramo(40, 89)));
  assert.equal(c.hayAnteriores, true);
});

test("respuestas atrasadas: no borran lo nuevo ni duplican los anteriores", () => {
  const c = conUltimos(CONVERSACION_VACIA, tramo(51, 101));
  assert.deepEqual(ids(conUltimos(c, tramo(51, 100)).mensajes), ids(tramo(51, 101)));
  assert.equal(conAnteriores(c, tramo(1, 40), 41), c);
});

test("el correo de mensajes sin leer dice cuántos y de cuántas personas, nunca el texto", async () => {
  const { correoSinLeer } = await import("../../lib/avisos-chat-reglas.ts");
  const uno = correoSinLeer(1, 1, "https://ejemplo.com");
  assert.equal(uno.asunto, "Tienes un mensaje sin leer");
  assert.match(uno.parrafos[0], /1 mensaje sin leer de 1 persona/);
  const varios = correoSinLeer(5, 2, "https://ejemplo.com");
  assert.equal(varios.asunto, "Tienes 5 mensajes sin leer");
  assert.match(varios.parrafos[0], /5 mensajes sin leer de 2 personas/);
  assert.equal(varios.boton.enlace, "https://ejemplo.com/chat");
  assert.ok(varios.parrafos.some((p) => p.includes("https://ejemplo.com/perfil")));
});
