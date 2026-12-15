// "Mi actividad" según el rol: las mini tarjetas de abajo del dashboard y sus filas en el Excel
import { dineroCorto, entero } from "@/lib/cliente/formatos";

export type MiActividad = Record<string, number> & { rol: string };

// "★ 4.5 (3)": promedio de las calificaciones que me dieron en tratos completados
const textoCalificacion = (m: MiActividad) =>
  m.misCalificaciones ? `★ ${Number(m.miCalificacion).toFixed(1)} (${entero(m.misCalificaciones)})` : "—";

export function datosMiActividad(m: MiActividad | undefined) {
  if (!m) return null;
  if (m.rol === "proveedor")
    return {
      titulo: "Mi actividad como proveedor",
      filas: [
        ["Mis ofertas publicadas", entero(m.misOfertas), m.misOfertas],
        ["Mis subastas activas", entero(m.misSubastasActivas), m.misSubastasActivas],
        ["Pujas recibidas", entero(m.pujasRecibidas), m.pujasRecibidas],
        ["Valor actual de mis lotes", dineroCorto(m.valorMisSubastas), m.valorMisSubastas],
        ["Subastas vendidas", entero(m.subastasVendidas), m.subastasVendidas],
        ["Monto vendido en subastas", dineroCorto(m.montoVendido), m.montoVendido],
        ["Ventas directas y por cotización", entero(m.ventasDirectas), m.ventasDirectas],
        ["Monto de ventas directas y por cotización", dineroCorto(m.montoVentasDirectas), m.montoVentasDirectas],
        ["Mensajes recibidos", entero(m.mensajesRecibidos), m.mensajesRecibidos],
        ["Mi calificación", textoCalificacion(m), m.miCalificacion || 0],
      ] as [string, string, number][],
    };
  if (m.rol === "emprendedor")
    return {
      titulo: "Mi actividad como emprendedor",
      filas: [
        ["Pujas realizadas", entero(m.misPujas), m.misPujas],
        ["Subastas en las que participo", entero(m.subastasParticipando), m.subastasParticipando],
        ["Subastas que voy ganando", entero(m.subastasLiderando), m.subastasLiderando],
        ["Monto de los lotes que lidero", dineroCorto(m.montoLiderando), m.montoLiderando],
        ["Subastas ganadas", entero(m.subastasGanadas), m.subastasGanadas],
        ["Monto de subastas ganadas", dineroCorto(m.montoGanado), m.montoGanado],
        ["Compras directas y por cotización", entero(m.comprasDirectas), m.comprasDirectas],
        ["Monto de compras directas y por cotización", dineroCorto(m.montoComprasDirectas), m.montoComprasDirectas],
        ["Mensajes recibidos", entero(m.mensajesRecibidos), m.mensajesRecibidos],
        ["Mi calificación", textoCalificacion(m), m.miCalificacion || 0],
      ] as [string, string, number][],
    };
  return null;
}

