// Categorías de materiales, por nombre: GET /api/categorias y la primera carga del Mercado
import { obtenerPool } from "@/lib/db";

export async function listarCategorias() {
  const { rows } = await obtenerPool().query<{ CategoriaID: number; NombreCategoria: string }>(
    'SELECT categoria_id AS "CategoriaID", nombre_categoria AS "NombreCategoria" FROM categorias_materiales ORDER BY nombre_categoria'
  );
  return rows;
}
