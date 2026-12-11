// Next llama a onRequestError con los errores del servidor que nadie atrapó: páginas, Server
// Components, Server Actions y rutas que no usan ruta(). Se guardan en errores_servidor (lib/errores.ts)
// para verlos en /admin y recibir el aviso por correo. Los de la API ya los guarda ruta() (lib/http.ts),
// que responde 500 sin dejar que el error llegue hasta aquí: no se cuentan dos veces.
import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  // pg solo funciona en Node (el proxy podría correr en otro runtime)
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { registrarError } = await import("@/lib/errores");
  // La ruta del archivo (/app/publicacion/[id]/page) agrupa mejor que la URL con su id
  const ruta = context.routePath ? context.routePath.replace(/^\/app/, "") || "/" : request.path;
  await registrarError(error, { metodo: request.method, ruta: `${ruta} (${context.routeType})` });
};
