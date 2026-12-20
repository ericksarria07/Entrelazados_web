// ==========================================================================
// VOLVER A SUBIR LAS FOTOS DE UN RESPALDO (Vercel Blob)
//
//   node scripts/restaurar-fotos.mjs <carpeta del respaldo> publico|privado [--subir]
//
// <carpeta> es la que queda al descifrar y desempacar el respaldo (ver README, «Respaldos»):
// trae publico/, privado/ y fotos.json. Sube cada archivo con su misma ruta, así las URL
// guardadas en la base siguen sirviendo. Sin --subir solo dice cuántos subiría.
// Token: BLOB_READ_WRITE_TOKEN (publico) o BLOB_PRIVADO_READ_WRITE_TOKEN (privado), del store
// de destino. Los archivos que ya existen se reemplazan.
// ==========================================================================
import { readFile } from "node:fs/promises";
import path from "node:path";
import { put } from "@vercel/blob";

const [, , carpeta, nombre, ...opciones] = process.argv;
const STORES = {
  publico: { acceso: "public", token: process.env.BLOB_READ_WRITE_TOKEN },
  privado: { acceso: "private", token: process.env.BLOB_PRIVADO_READ_WRITE_TOKEN },
};
const store = STORES[nombre];
if (!carpeta || !store) {
  console.error("Uso: node scripts/restaurar-fotos.mjs <carpeta> publico|privado [--subir]");
  process.exit(2);
}
const subir = opciones.includes("--subir");

const indice = JSON.parse(await readFile(path.join(carpeta, "fotos.json"), "utf8"));
const archivos = indice[nombre] ?? [];
const TIPOS = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

if (!subir) {
  console.log(`Se subirían ${archivos.length} archivos al store ${nombre}. Agrega --subir para hacerlo.`);
  process.exit(0);
}
if (!store.token?.trim()) {
  console.error(`❌ Falta el token del store ${nombre}`);
  process.exit(1);
}

const base = path.resolve(carpeta, nombre);
let subidos = 0;
for (const { pathname } of archivos) {
  const archivo = path.resolve(base, pathname);
  if (!archivo.startsWith(base + path.sep)) throw new Error("Ruta inválida en fotos.json");
  const extension = path.extname(pathname).slice(1).toLowerCase();
  await put(pathname, await readFile(archivo), {
    access: store.acceso,
    token: store.token,
    contentType: TIPOS[extension],
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  subidos++;
}
console.log(`✔ ${subidos} archivos subidos al store ${nombre}`);
