// Datos reales para la portada y el inicio: cuántas publicaciones
// hay en cada grupo y de qué departamentos, lo más guardado en favoritos esta semana y de
// dónde son los proveedores. Solo cuenta publicaciones disponibles de proveedores activos.
import { obtenerPool } from "@/lib/db";
import { urlsDeFotos } from "@/lib/ofertas";
import { GRUPOS, type Grupo, grupoDeCategoria } from "@/lib/portada-reglas";

const DISPONIBLE = `NOT o.agotada AND u.estado_cuenta = 'Activo' AND u.eliminada_en IS NULL`;

export type DatosPortada = {
  grupos: Record<Grupo, { publicaciones: number; lugares: string[] }>;
  buscados: { id: number; titulo: string; precio: number; unidad: string; categoria: string; departamento: string | null; foto: string | null }[];
  departamentos: { departamento: string; proveedores: number }[];
};

export async function datosDeLaPortada(): Promise<DatosPortada> {
  const pool = obtenerPool();
  const [porCategoria, buscados, departamentos] = await Promise.all([
    pool.query<{ categoria: string; departamento: string | null; n: number }>(
      `SELECT c.nombre_categoria AS categoria, d.nombre_departamento AS departamento, count(*)::int AS n
       FROM ofertas o
       JOIN usuarios u ON u.usuario_id = o.proveedor_id
       JOIN categorias_materiales c ON c.categoria_id = o.categoria_id
       LEFT JOIN perfiles_usuarios p ON p.usuario_id = o.proveedor_id
       LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
       WHERE ${DISPONIBLE}
       GROUP BY c.nombre_categoria, d.nombre_departamento`
    ),
    pool.query<{ id: number; titulo: string; precio: string; unidad: string; categoria: string; departamento: string | null }>(
      `SELECT o.oferta_id AS id, o.titulo_material AS titulo, o.precio, o.unidad_medida AS unidad,
              c.nombre_categoria AS categoria, d.nombre_departamento AS departamento
       FROM ofertas o
       JOIN usuarios u ON u.usuario_id = o.proveedor_id
       JOIN categorias_materiales c ON c.categoria_id = o.categoria_id
       LEFT JOIN perfiles_usuarios p ON p.usuario_id = o.proveedor_id
       LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
       LEFT JOIN favoritos f ON f.oferta_id = o.oferta_id AND f.fecha_guardado >= now() - interval '7 days'
       WHERE ${DISPONIBLE}
       GROUP BY o.oferta_id, c.nombre_categoria, d.nombre_departamento
       ORDER BY count(f.oferta_id) DESC, o.fecha_publicacion DESC NULLS LAST, o.oferta_id DESC
       LIMIT 4`
    ),
    pool.query<{ departamento: string; proveedores: number }>(
      `SELECT d.nombre_departamento AS departamento, count(DISTINCT o.proveedor_id)::int AS proveedores
       FROM ofertas o
       JOIN usuarios u ON u.usuario_id = o.proveedor_id
       JOIN perfiles_usuarios p ON p.usuario_id = o.proveedor_id
       JOIN departamentos d ON d.departamento_id = p.departamento_id
       WHERE ${DISPONIBLE}
       GROUP BY d.nombre_departamento
       ORDER BY proveedores DESC, departamento
       LIMIT 8`
    ),
  ]);

  // Publicaciones y departamentos por grupo (los 2 departamentos con más publicaciones)
  const acumulado = Object.fromEntries(GRUPOS.map((g) => [g, { total: 0, lugares: new Map<string, number>() }])) as Record<
    Grupo,
    { total: number; lugares: Map<string, number> }
  >;
  for (const f of porCategoria.rows) {
    const g = grupoDeCategoria(f.categoria);
    if (!g) continue;
    acumulado[g].total += f.n;
    if (f.departamento) acumulado[g].lugares.set(f.departamento, (acumulado[g].lugares.get(f.departamento) ?? 0) + f.n);
  }
  const grupos = Object.fromEntries(
    GRUPOS.map((g) => [
      g,
      {
        publicaciones: acumulado[g].total,
        lugares: [...acumulado[g].lugares].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([l]) => l),
      },
    ])
  ) as DatosPortada["grupos"];

  const fotos = await urlsDeFotos(buscados.rows.map((b) => b.id));
  return {
    grupos,
    buscados: buscados.rows.map((b) => ({ ...b, precio: Number(b.precio), foto: fotos.get(b.id)?.[0] ?? null })),
    departamentos: departamentos.rows,
  };
}
