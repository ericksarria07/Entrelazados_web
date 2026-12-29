// GET /api/categorias: categorías de materiales para los formularios y filtros (de rutas/publicas.js)
import { listarCategorias } from "@/lib/categorias";
import { conRespaldo, json } from "@/lib/http";

export const GET = conRespaldo([], async () => json(await listarCategorias()));
