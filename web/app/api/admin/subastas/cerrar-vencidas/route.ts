// POST /api/admin/subastas/cerrar-vencidas: cerrar ahora las subastas vencidas (de rutas/admin.js).
// Normalmente se cierran solas (cierre perezoso y la corrida de cada hora, ver lib/cierre-subastas.ts).
import { autorDe, registrar } from "@/lib/bitacora";
import { urlPublica } from "@/lib/config";
import { cerrarVencidas } from "@/lib/cierre-subastas";
import { obtenerPool } from "@/lib/db";
import { json, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";

export const POST = ruta(async (req) => {
  const admin = await exigirAdmin(req);
  const cerradas = await cerrarVencidas(urlPublica(req));
  // El cierre va en sus propias transacciones (también lo hace la corrida de cada hora): se anota después
  await registrar(obtenerPool(), autorDe(req, admin), { accion: "subastas_cerrar", objetivo: "Subastas", detalle: { cerradas: cerradas.length } });
  return json({
    message: cerradas.length ? `Se cerraron ${cerradas.length} subasta(s) vencida(s).` : "No había subastas vencidas por cerrar.",
    cerradas,
  });
});
