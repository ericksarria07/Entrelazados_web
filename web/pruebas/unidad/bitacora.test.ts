// Bitácora de administración (lib/bitacora-reglas.ts)
import assert from "node:assert/strict";
import { test } from "node:test";
import { esAccion, leerFiltros, limpiarDetalle, textoAccion, textoDetalle } from "../../lib/bitacora-reglas.ts";

const filtros = (q: string) => leerFiltros(new URLSearchParams(q));

test("sin filtros, todo queda en null", () => {
  assert.deepEqual(filtros(""), { adminId: null, accion: null, usuarioId: null, desde: null, hasta: null });
});

test("filtros válidos", () => {
  assert.deepEqual(filtros("admin=3&accion=usuario_estado&usuario=42&desde=2026-12-01&hasta=2026-12-13"), {
    adminId: 3,
    accion: "usuario_estado",
    usuarioId: 42,
    desde: "2026-12-01",
    hasta: "2026-12-13",
  });
});

test("ids, acciones y fechas mal escritos dan error", () => {
  for (const q of ["admin=abc", "usuario=-2", "usuario=1.5", "accion=borrar_todo", "accion=toString", "desde=13/12/2026", "hasta=2026-02-30x", "desde=2026-12-10&hasta=2026-12-01"]) {
    assert.ok("error" in filtros(q), q);
  }
});

test("las acciones tienen su texto", () => {
  assert.equal(esAccion("verificacion_ver_foto"), true);
  assert.equal(esAccion("hasOwnProperty"), false);
  assert.equal(textoAccion("usuario_correo"), "Corrigió el correo");
  assert.equal(textoAccion("desconocida"), "desconocida");
});

test("el detalle nunca guarda contraseñas, tokens ni rutas de documentos, tampoco anidados", () => {
  assert.deepEqual(
    limpiarDetalle({ antes: "a@b.com", contrasena: "x", token_verificacion: "t", extra: { foto_url: "u", ruta_cedula: "c", ok: 1 }, vacio: undefined, nada: null }),
    { antes: "a@b.com", extra: { ok: 1 }, nada: null }
  );
});

test("texto del detalle para el panel y el Excel", () => {
  assert.equal(textoDetalle({ antes: "Activo", despues: "Suspendido", motivo: "Spam reiterado", dias: null }), "Antes: Activo · Después: Suspendido · Motivo: Spam reiterado");
  assert.equal(textoDetalle({}), "");
  assert.equal(textoDetalle({ otra: { a: 1 } }), 'otra: {"a":1}');
});
