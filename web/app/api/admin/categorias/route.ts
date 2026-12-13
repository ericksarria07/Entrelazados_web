// POST /api/admin/categorias { nombreCategoria, descripcion? }: crear una categoría (de rutas/admin.js)
import { autorDe, registrar } from "@/lib/bitacora";
import { enTransaccion } from "@/lib/db";
import { ErrorHttp, json, leerCuerpo, ruta } from "@/lib/http";
import { exigirAdmin } from "@/lib/sesion";
import { textoLimpio } from "@/lib/utilidades";

export const POST = ruta(async (req) => {
  const admin = await exigirAdmin(req);
  const b = await leerCuerpo(req);
  const nombre = textoLimpio(b.nombreCategoria);
  if (!nombre) throw new ErrorHttp(400, "El nombre de la categoría es obligatorio.");
  try {
    const id = await enTransaccion(async (c) => {
      const {
        rows: [nueva],
      } = await c.query<{ categoria_id: number }>(
        "INSERT INTO categorias_materiales (nombre_categoria, descripcion) VALUES ($1, $2) RETURNING categoria_id",
        [nombre, b.descripcion || null]
      );
      await registrar(c, autorDe(req, admin), { accion: "categoria_crear", objetivo: "Categoria", objetivoId: nueva.categoria_id, detalle: { nombre } });
      return nueva.categoria_id;
    });
    return json({ success: true, id, message: `Categoría '${nombre}' creada exitosamente.` });
  } catch (err) {
    console.error("❌ Error al crear categoría:", (err as Error).message);
    throw new ErrorHttp(500, "Error al registrar la nueva categoría o ya existe.");
  }
});
