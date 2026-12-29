// Tipos y ayudas del Mercado
import type { Categoria } from "@/lib/cliente/categorias";
import type { Pagina } from "@/lib/cliente/cargar";
import type { Distancia } from "@/lib/distancias-reglas";

export type Oferta = {
  OfertaID: number;
  ProveedorID: number;
  TituloMaterial: string;
  Descripcion?: string | null;
  Precio: number | string;
  UnidadMedida: string;
  // Desde quien mira; null en las propias o si no se reconoce la ubicación
  Distancia?: Distancia | null;
  Departamento?: string | null;
  ProveedorVerificado?: boolean;
  CategoriaID: number;
  NombreCategoria: string;
  NombreProveedor?: string | null;
  CalificacionProveedor?: number | null;
  TotalCalificaciones?: number | null;
  ConPujas?: boolean; // su subasta ya tiene pujas: no se vende directo
  SolicitudAbierta?: boolean; // quien mira ya pidió comprarla
  Fotos?: string[];
  CantidadDisponible?: number | null; // null = el proveedor no la indicó
  EscalonesPrecio?: { desde: number; precio: number }[]; // precio por volumen, ordenado por cantidad
  Agotada?: boolean; // marcada como agotada o sin cantidad
};
export type Subasta = {
  SubastaID: number;
  ProveedorID: number;
  TituloLote: string;
  NombreCategoria?: string | null;
  TotalPujas: number;
  FechaFin: string;
  PrecioBase: number | string;
  PrecioActual: number | string;
  Foto?: string | null;
  FechaInicio?: string;
  TienePrecioMinimo?: boolean;
  MinimoAlcanzado?: boolean | null; // null = sin precio mínimo
  PrecioMinimo?: number | string | null; // solo llega a su proveedor
};
export type { Pagina } from "@/lib/cliente/cargar";
// Lo que el servidor manda ya armado con la página. consulta: la de esas ofertas (lib/mercado-reglas.ts);
// marca: distinta en cada carga, para usarlas una sola vez (al volver con Atrás se piden de nuevo)
export type DatosIniciales = { marca: string; consulta: string; ofertas: Pagina<Oferta>; categorias: Categoria[] };
export type Pestana = "listings" | "auctions" | "map" | "favorites" | "pedidos" | "grupos";

export { plural } from "@/lib/cliente/formatos";

// "Cierra en 3 d 4 h"... (pronto = menos de 24 horas)
export function tiempoRestante(fechaFin: string) {
  const minutos = Math.max(0, Math.floor((new Date(fechaFin).getTime() - Date.now()) / 60000));
  const dias = Math.floor(minutos / 1440),
    horas = Math.floor((minutos % 1440) / 60),
    mins = minutos % 60;
  let texto;
  if (dias > 0) texto = `Cierra en ${dias} d ${horas} h`;
  else if (horas > 0) texto = `Cierra en ${horas} h ${mins} min`;
  else texto = minutos > 0 ? `Cierra en ${mins} min` : "Cerrando…";
  return { texto, pronto: minutos < 1440 };
}
