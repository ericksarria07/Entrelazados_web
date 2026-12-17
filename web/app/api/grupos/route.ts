// GET /api/grupos[?oferta=ID] (emprendedores): compras en grupo abiertas a las que me puedo sumar
// (estoy dentro de su radio) y las mías. POST /api/grupos: abrir una sobre una publicación con
// precio por cantidad { ofertaId, escalon, cantidad, dias?, radioKm? }. Ver lib/grupos.ts.
import { urlPublica } from "@/lib/config";
import { abrirGrupo, gruposCerca } from "@/lib/grupos";
import { json, leerCuerpo, ruta } from "@/lib/http";
import { limite } from "@/lib/limites";
import { exigirRoles, exigirSesion } from "@/lib/sesion";
import { enteroPositivo } from "@/lib/utilidades";

export const GET = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  return json(await gruposCerca(usuario.id, enteroPositivo(new URL(req.url).searchParams.get("oferta"))));
});

export const POST = ruta(async (req) => {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "emprendedor");
  await limite("compras", `u${usuario.id}`).consumir();
  return json(await abrirGrupo(usuario.id, await leerCuerpo(req), urlPublica(req)), 201);
});
