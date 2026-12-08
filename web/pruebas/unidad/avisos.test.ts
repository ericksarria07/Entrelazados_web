// Avisos propios (lib/cliente/avisos.ts): mensajes, ventanas en fila y sus respuestas
import assert from "node:assert/strict";
import { test } from "node:test";
import { avisar, confirmar, duracionAviso, leerEstado, pedirCalificacion, pedirTexto, quitarAviso } from "../../lib/cliente/avisos.ts";

test("los mensajes repetidos no se apilan y quedan como máximo 3", () => {
  for (const t of ["a", "b", "b", "c", "d", ""]) avisar(t);
  assert.deepEqual(leerEstado().avisos.map((x) => x.texto), ["b", "c", "d"]);
  quitarAviso(leerEstado().avisos[0].id);
  assert.deepEqual(leerEstado().avisos.map((x) => x.texto), ["c", "d"]);
});

test("un mensaje largo dura más, con tope", () => {
  assert.equal(duracionAviso({ texto: "Listo.", error: false }), 5000);
  assert.equal(duracionAviso({ texto: "Falló.", error: true }), 8000);
  assert.equal(duracionAviso({ texto: "x".repeat(1000), error: false }), 15000);
});

test("las ventanas esperan su turno y cada una recibe su respuesta", async () => {
  const si = confirmar({ titulo: "1", aceptar: "Sí" });
  const no = confirmar({ titulo: "2", aceptar: "Sí" });
  const texto = pedirTexto({ titulo: "3", etiqueta: "Motivo", aceptar: "Enviar" });
  const estrellas = pedirCalificacion("Curtiembre");
  assert.equal(leerEstado().ventanas.length, 4);
  leerEstado().ventanas[0].responder({ texto: "", estrellas: 0 });
  leerEstado().ventanas[0].responder(null);
  leerEstado().ventanas[0].responder({ texto: "  sin stock ", estrellas: 0 });
  leerEstado().ventanas[0].responder({ texto: " bien ", estrellas: 4 });
  assert.deepEqual(await Promise.all([si, no, texto, estrellas]), [true, false, "sin stock", { puntuacion: 4, comentario: "bien" }]);
  assert.equal(leerEstado().ventanas.length, 0);
});
