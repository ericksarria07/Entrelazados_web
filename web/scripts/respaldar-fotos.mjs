// ==========================================================================
// RESPALDO DE LAS FOTOS (Vercel Blob)
//
//   node scripts/respaldar-fotos.mjs <carpeta> [--exigir]
//
// Baja todos los archivos de los dos Blob stores a <carpeta>:
//   publico/  entrelazados-fotos  (fotos de publicaciones y de perfil), token BLOB_READ_WRITE_TOKEN
//   privado/  entrelazados-chat   (fotos del chat), token BLOB_PRIVADO_READ_WRITE_TOKEN
// Los documentos de la verificación (verificacion/ del store privado) NO se respaldan: son
// cédulas y selfies que se borran 30 días después de revisarlas (lib/verificacion.ts), y un
// respaldo de 90 días los guardaría más tiempo. Si se pierden, el proveedor los manda otra vez.
// Cada archivo queda con su misma ruta (publico/ofertas/<uuid>.webp, privado/chat/<uuid>.webp)
// y en <carpeta>/fotos.json va la lista con tamaño y fecha. Lo usa el workflow
// .github/workflows/respaldo.yml; para volver a subirlas: scripts/restaurar-fotos.mjs.
// Con --exigir falla si falta alguno de los dos tokens (en el workflow siempre).
// Solo imprime cantidades, nunca rutas ni tokens: los logs de Actions de un repo público
// los puede ver cualquiera.
// ==========================================================================
import { createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { get, list } from "@vercel/blob";

const [, , destino, ...opciones] = process.argv;
if (!destino) {
  console.error("Uso: node scripts/respaldar-fotos.mjs <carpeta> [--exigir]");
  process.exit(2);
}
const exigir = opciones.includes("--exigir");

const STORES = [
  { nombre: "publico", acceso: "public", token: process.env.BLOB_READ_WRITE_TOKEN },
  { nombre: "privado", acceso: "private", token: process.env.BLOB_PRIVADO_READ_WRITE_TOKEN },
];
const EN_PARALELO = 8;
const SIN_RESPALDO = /^verificacion\//;

// Una ruta del store nunca debería salir de su carpeta, pero se revisa igual
function rutaSegura(base, pathname) {
  const destinoArchivo = path.resolve(base, pathname);
  if (!destinoArchivo.startsWith(path.resolve(base) + path.sep)) throw new Error("Ruta de blob inválida");
  return destinoArchivo;
}

async function bajar(store, blob, base) {
  const archivo = rutaSegura(base, blob.pathname);
  await mkdir(path.dirname(archivo), { recursive: true });
  let cuerpo;
  if (store.acceso === "private") {
    const r = await get(blob.pathname, { access: "private", token: store.token, useCache: false });
    if (!r?.stream) throw new Error("No se pudo leer un archivo privado");
    cuerpo = r.stream;
  } else {
    const r = await fetch(blob.url);
    if (!r.ok || !r.body) throw new Error(`HTTP ${r.status} al bajar un archivo público`);
    cuerpo = r.body;
  }
  await pipeline(Readable.fromWeb(cuerpo), createWriteStream(archivo));
}

async function respaldarStore(store) {
  const base = path.join(destino, store.nombre);
  const blobs = [];
  let cursor;
  do {
    const pagina = await list({ token: store.token, cursor, limit: 1000 });
    blobs.push(...pagina.blobs.filter((b) => !SIN_RESPALDO.test(b.pathname)));
    cursor = pagina.hasMore ? pagina.cursor : undefined;
  } while (cursor);

  // Pocos a la vez para no saturar la red ni el límite de Vercel
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < blobs.length) {
      const blob = blobs[siguiente++];
      await bajar(store, blob, base);
    }
  };
  await Promise.all(Array.from({ length: EN_PARALELO }, trabajador));

  const bytes = blobs.reduce((total, b) => total + b.size, 0);
  console.log(`✔ ${store.nombre}: ${blobs.length} archivos (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
  return blobs.map((b) => ({ pathname: b.pathname, size: b.size, uploadedAt: b.uploadedAt }));
}

const indice = {};
for (const store of STORES) {
  if (!store.token?.trim()) {
    const mensaje = `Falta el token del store ${store.nombre}`;
    if (exigir) {
      console.error(`❌ ${mensaje}`);
      process.exit(1);
    }
    console.warn(`⚠️  ${mensaje}: se omite`);
    continue;
  }
  indice[store.nombre] = await respaldarStore(store);
}
await mkdir(destino, { recursive: true });
await writeFile(path.join(destino, "fotos.json"), JSON.stringify(indice, null, 2));
