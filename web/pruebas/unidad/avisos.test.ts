// Avisos propios (lib/cliente/avisos.ts): mensajes, ventanas en fila y sus respuestas
import assert from "node:assert/strict";
import { test } from "node:test";
import { avisar, confirmar, duracionAviso, leerEstado, pedirCalificacion, pedirSuspension, pedirTexto, quitarAviso } from "../../lib/cliente/avisos.ts";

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
  leerEstado().ventanas[0].responder({ texto: "", estrellas: 0, opcion: "" });
  leerEstado().ventanas[0].responder(null);
  leerEstado().ventanas[0].responder({ texto: "  sin stock ", estrellas: 0, opcion: "" });
  leerEstado().ventanas[0].responder({ texto: " bien ", estrellas: 4, opcion: "" });
  assert.deepEqual(await Promise.all([si, no, texto, estrellas]), [true, false, "sin stock", { puntuacion: 4, comentario: "bien" }]);
  assert.equal(leerEstado().ventanas.length, 0);
});

test("pedirSuspension arma la lista de días y devuelve el motivo y los días", async () => {
  const s = pedirSuspension("Ana", { minimo: 10, maximo: 300, dias: [null, 1, 7] });
  const [v] = leerEstado().ventanas;
  assert.equal(v.campo?.minimo, 10);
  assert.deepEqual(
    v.lista?.opciones.map((o) => o.texto),
    ["Hasta que la reactive", "1 día", "7 días"]
  );
  v.responder({ texto: "  Publicó cuero robado ", estrellas: 0, opcion: "7" });
  assert.deepEqual(await s, { motivo: "Publicó cuero robado", dias: 7 });
  const sinFin = pedirSuspension("Ana", { minimo: 10, maximo: 300, dias: [null] });
  leerEstado().ventanas[0].responder({ texto: "Fraude reiterado", estrellas: 0, opcion: "" });
  assert.deepEqual(await sinFin, { motivo: "Fraude reiterado", dias: null });
});
