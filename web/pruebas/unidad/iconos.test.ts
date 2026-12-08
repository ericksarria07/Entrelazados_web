// Cada ícono "ti-…" del código existe en la hoja de Tabler que carga app/layout.tsx.
// Uno que no existe no da error: solo deja el hueco vacío en la pantalla.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const raiz = join(import.meta.dirname, "../..");

test("todos los íconos que usa el sitio están en la fuente cargada", () => {
  const css = readFileSync(join(raiz, "node_modules/@tabler/icons-webfont/dist/tabler-icons.min.css"), "utf8");
  const existen = new Set([...css.matchAll(/\.(ti-[a-z0-9-]+):+before/g)].map((m) => m[1]));
  const usados = new Map<string, string>();
  for (const carpeta of ["app", "componentes", "lib"]) {
    for (const archivo of readdirSync(join(raiz, carpeta), { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(archivo)) continue;
      const codigo = readFileSync(join(raiz, carpeta, archivo), "utf8");
      for (const m of codigo.matchAll(/\bti-[a-z0-9-]+/g)) usados.set(m[0], `${carpeta}/${archivo}`);
    }
  }
  assert.ok(usados.size > 50, `solo se encontraron ${usados.size} íconos`);
  assert.deepEqual([...usados].filter(([icono]) => !existen.has(icono)), []);
});
