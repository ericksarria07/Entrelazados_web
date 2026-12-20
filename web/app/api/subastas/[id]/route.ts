// /api/subastas/[id]: el proveedor maneja su subasta sin tocar la publicación
//   PATCH  { dias?, precioMinimo? }  cambiar la duración (días desde que abrió) o el precio mínimo
//   DELETE                            cancelarla
// Solo su proveedor, mientras esté abierta y SIN pujas: con pujas ya hay alguien comprometido y no
// se le cambian las reglas (el administrador sí puede retirar la publicación, con aviso a quienes pujaron).
// SELECT ... FOR UPDATE: una puja que entra a la vez espera, y después ya ve los cambios (o la cancelación).
import type { PoolClient } from "pg";
import { enTransaccion } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { type Usuario, exigirRoles, exigirSesion } from "@/lib/sesion";
import { leerPrecioMinimo, nuevaFechaFin } from "@/lib/subastas-reglas";
import { aTodos } from "@/lib/tiempo-real";
import { enteroPositivo } from "@/lib/utilidades";

type Contexto = RouteContext<"/api/subastas/[id]">;
type Fila = { subasta_id: number; proveedor_id: number; estado: string; vencida: boolean; fecha_inicio: Date; precio_base: string; pujas: number };

// La subasta bloqueada y lista para cambiar; si no se puede, el motivo como ErrorHttp
async function subastaEditable(c: PoolClient, usuario: Usuario, idTexto: string): Promise<Fila> {
  const id = enteroPositivo(idTexto);
  if (!id) throw new ErrorHttp(404, "La subasta no existe.");
  const {
    rows: [s],
  } = await c.query<Fila>(
    `SELECT subasta_id, proveedor_id, estado, fecha_fin <= now() AS vencida, fecha_inicio, precio_base,
            (SELECT count(*)::int FROM pujas p WHERE p.subasta_id = s.subasta_id) AS pujas
     FROM subastas s WHERE subasta_id = $1 FOR UPDATE`,
    [id]
  );
  if (!s) throw new ErrorHttp(404, "La subasta no existe.");
  if (s.proveedor_id !== usuario.id) throw new ErrorHttp(403, "Solo quien abrió la subasta puede cambiarla.");
  if (s.estado !== "Activa" || s.vencida) throw new ErrorHttp(409, "Esta subasta ya terminó.");
  if (s.pujas > 0) throw new ErrorHttp(409, "Esta subasta ya tiene pujas: no se puede cambiar ni cancelar. Espera a que cierre.");
  return s;
}

async function proveedor(req: Request) {
  const usuario = await exigirSesion(req);
  exigirRoles(usuario, "proveedor");
  return usuario;
}

export const PATCH = ruta<Contexto>(async (req, ctx) => {
  const usuario = await proveedor(req);
  const b = await leerCuerpo(req);
  const cambiaDias = b.dias !== undefined;
  const cambiaMinimo = Object.hasOwn(b, "precioMinimo");
  if (!cambiaDias && !cambiaMinimo) throw new ErrorHttp(400, "Indica la duración o el precio mínimo.");
  const { id } = await ctx.params;

  const r = await enTransaccion(async (c) => {
    const s = await subastaEditable(c, usuario, id);
    const cambios: string[] = [];
    const params: unknown[] = [s.subasta_id];
    let fechaFin: Date | null = null;
    if (cambiaDias) {
      const nueva = nuevaFechaFin(b.dias, s.fecha_inicio);
      if ("error" in nueva) throw new ErrorHttp(400, nueva.error, { campo: "dias" });
      fechaFin = nueva.fechaFin;
      cambios.push(`fecha_fin = $${params.push(fechaFin)}`);
    }
    if (cambiaMinimo) {
      const minimo = leerPrecioMinimo(b.precioMinimo, Number(s.precio_base));
      if ("error" in minimo) throw new ErrorHttp(400, minimo.error, { campo: "precioMinimo" });
      cambios.push(`precio_minimo = $${params.push(minimo.precioMinimo)}`);
    }
    const {
      rows: [nueva],
    } = await c.query<{ fecha_fin: Date; precio_minimo: string | null }>(
      `UPDATE subastas SET ${cambios.join(", ")} WHERE subasta_id = $1 RETURNING fecha_fin, precio_minimo`,
      params
    );
    return { subastaId: s.subasta_id, fechaFin: nueva.fecha_fin, precioMinimo: nueva.precio_minimo === null ? null : Number(nueva.precio_minimo) };
  });
  aTodos("subastas:cambio", { subastaId: r.subastaId, motivo: "editada" });
  return json({ success: true, ...r, message: "Guardamos los cambios de tu subasta." });
});

export const DELETE = ruta<Contexto>(async (req, ctx) => {
  const usuario = await proveedor(req);
  const { id } = await ctx.params;
  const subastaId = await enTransaccion(async (c) => {
    const s = await subastaEditable(c, usuario, id);
    await c.query("UPDATE subastas SET estado = 'Cancelada' WHERE subasta_id = $1", [s.subasta_id]);
    return s.subasta_id;
  });
  aTodos("subastas:cambio", { subastaId, motivo: "cancelada" });
  return json({ success: true, message: "Cancelaste la subasta. Tu publicación sigue en el Mercado." });
});
