// GET /uploads/ofertas/<uuid>.<ext>: fotos de publicaciones guardadas en disco (tu máquina y las
// pruebas). En Vercel las fotos están en Vercel Blob y esta ruta no encuentra nada (404).
import { connection } from "next/server";
import { servirFotoLocal } from "@/lib/fotos";

export async function GET(_req: Request, ctx: RouteContext<"/uploads/ofertas/[archivo]">) {
  await connection();
  return servirFotoLocal("ofertas", (await ctx.params).archivo);
}
