// Lo que se cuenta de cada perfil en el registro (/unirse): las tarjetas de la primera pantalla y
// la vista previa del perfil.
import type { PoseKan } from "@/componentes/imagenes-fijas";
import type { Rol } from "./FormularioRegistro";

export type Perfil = {
  rol: Rol;
  /** id del botón que lo elige (las pruebas y el recorrido lo usan) */
  id: string;
  icono: string;
  /** En primera persona, para la tarjeta grande de la primera pantalla */
  yo: string;
  quien: string;
  pose: PoseKan;
  ventajas: { icono: string; texto: string }[];
};

export const PERFILES: Perfil[] = [
  {
    rol: "Proveedor",
    id: "optProveedor",
    icono: "ti-truck-delivery",
    yo: "Vendo cuero e insumos",
    pose: "telefono",
    quien: "Vendés cuero, herrajes, suelas o insumos.",
    ventajas: [
      { icono: "ti-building-store", texto: "Publicá tus materiales gratis y con fotos." },
      { icono: "ti-gavel", texto: "Abrí subastas y recibí pujas." },
      { icono: "ti-file-invoice", texto: "Respondé pedidos de cotización de los talleres." },
      { icono: "ti-star", texto: "Cada trato cerrado deja un comprobante y una calificación." },
    ],
  },
  {
    rol: "Emprendedor",
    id: "optEmprendedor",
    icono: "ti-shoe",
    yo: "Tengo un taller y compro materia prima",
    pose: "saludando",
    quien: "Tenés un taller de calzado o marroquinería y comprás materia prima.",
    ventajas: [
      { icono: "ti-map-pin", texto: "Compará precios y mirá a cuántos km está cada proveedor." },
      { icono: "ti-scale", texto: "Pedí cotizaciones y elegí la que más te conviene." },
      { icono: "ti-heart", texto: "Negociá por chat y guardá tus favoritos." },
      { icono: "ti-chart-bar", texto: "Llevá tus tratos y gastos en tu dashboard." },
    ],
  },
];
