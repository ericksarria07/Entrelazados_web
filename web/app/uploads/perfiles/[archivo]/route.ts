// GET /uploads/perfiles/<uuid>.<ext>: fotos de perfil guardadas en disco (tu máquina y las
// pruebas). En Vercel están en Vercel Blob y esta ruta no encuentra nada (404).
import { connection } from "next/server";
import { servirFotoLocal } from "@/lib/fotos";

export async function GET(_req: Request, ctx: RouteContext<"/uploads/perfiles/[archivo]">) {
  await connection();
  return servirFotoLocal("perfiles", (await ctx.params).archivo);
}
