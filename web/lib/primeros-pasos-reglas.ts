// Primeros pasos de /inicio: qué le falta a cada perfil para dejar su cuenta lista. Parte pura
// (sin base de datos), probada en pruebas/unidad/primeros-pasos.test.ts; la consulta está en
// lib/primeros-pasos.ts y la tarjeta en app/(sitio)/(con-sesion)/inicio/_componentes/.

export type EstadoCuenta = {
  foto: boolean;
  ubicacion: boolean;
  verificacion: boolean; // mandó los documentos o ya está verificado
  publicaciones: number;
  pedidos: number;
  alertas: number;
};

export type Paso = { id: string; icono: string; texto: string; ayuda: string; href: string; hecho: boolean };

// El administrador no tiene primeros pasos (null). Los dos perfiles tienen 4, en este orden
export function pasosDe(rol: string, e: EstadoCuenta): Paso[] | null {
  const r = rol.toLowerCase();
  if (r !== "proveedor" && r !== "emprendedor") return null;
  const proveedor = r === "proveedor";
  const comunes: Paso[] = [
    {
      id: "foto",
      icono: "ti-camera",
      texto: "Poné tu foto de perfil",
      ayuda: "Así te reconocen en el mercado y en el chat.",
      href: "/perfil#foto",
      hecho: e.foto,
    },
    {
      id: "ubicacion",
      icono: "ti-map-pin",
      texto: proveedor ? "Marcá tu negocio en el mapa" : "Marcá tu taller en el mapa",
      ayuda: proveedor ? "Los talleres ven a cuántos kilómetros estás." : "Vas a ver a cuántos kilómetros está cada proveedor.",
      href: "/perfil?editar=ubicacion#ubicacion",
      hecho: e.ubicacion,
    },
  ];
  const propios: Paso[] = proveedor
    ? [
        {
          id: "publicar",
          icono: "ti-building-store",
          texto: "Publicá tu primer material",
          ayuda: "Con fotos y precio; si querés, abrí una subasta.",
          href: "/dashboard",
          hecho: e.publicaciones > 0,
        },
        {
          id: "verificacion",
          icono: "ti-rosette-discount-check",
          texto: "Pedí la insignia «Verificado»",
          ayuda: "Es opcional y les da confianza a los talleres.",
          href: "/perfil#verificacion",
          hecho: e.verificacion,
        },
      ]
    : [
        {
          id: "pedido",
          icono: "ti-file-invoice",
          texto: "Pedí tu primera cotización",
          ayuda: "Contá qué material necesitás y los proveedores te mandan su precio.",
          href: "/mercado#tab-pedidos",
          hecho: e.pedidos > 0,
        },
        {
          id: "alerta",
          icono: "ti-bell-ringing",
          texto: "Creá una alerta de búsqueda",
          ayuda: "Te avisamos cuando publiquen lo que buscás.",
          href: "/mercado#tab-favorites",
          hecho: e.alertas > 0,
        },
      ];
  return [...comunes, ...propios];
}

// Cuántos lleva hechos; la tarjeta no se muestra cuando están todos
export function avance(pasos: Paso[]) {
  const hechos = pasos.filter((p) => p.hecho).length;
  return { hechos, total: pasos.length, completo: hechos === pasos.length };
}
