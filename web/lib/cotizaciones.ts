// ==========================================================================
// PEDIDOS DE COTIZACIÓN (reglas en cotizaciones-reglas.ts)
//
// Un emprendedor pide un material que no encuentra publicado: título, categoría, cantidad, unidad,
// precio máximo opcional y de 1 a 30 días para recibir precios. Le avisamos a los proveedores que
// publican en esa categoría (como mucho 50; por correo, uno al día). Cada proveedor manda una
// cotización por unidad y la puede cambiar mientras el pedido siga abierto; los demás proveedores
// solo ven cuántas hay, no los precios. Al vencer, el cron lo cierra y le avisa al emprendedor.
//
// Los bloqueos valen en los dos sentidos: el proveedor no ve el pedido ni puede cotizarlo.
//
// ELEGIR: quien pidió escoge una cotización (abierto o ya vencido). Se crea el trato
// (tipo_origen 'Cotizacion', origen_id = pedido) ya en proceso, con la cantidad y el precio
// cotizados; se avisa al elegido y, después de responder, a los demás.
// ==========================================================================
import { after } from "next/server";
import { exigirSinBloqueo } from "@/lib/bloqueos";
import { textoCantidad, totalCompra } from "@/lib/compras-reglas";
import {
  type DatosPedido,
  aceptaCotizaciones,
  fechaLimite,
  impedimentoEleccion,
  validarCotizacion,
  validarPedido,
} from "@/lib/cotizaciones-reglas";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { distanciasA } from "@/lib/distancias";
import { ErrorHttp } from "@/lib/http";
import { aUsuario } from "@/lib/tiempo-real";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { cordobas, enteroPositivo } from "@/lib/utilidades";

export const MAX_PEDIDOS_ABIERTOS = 10;
export const MAX_AVISADOS = 50;
const ENLACE = "/mercado#tab-pedidos";
const NO_EXISTE = "Ese pedido no existe o ya no está disponible.";
const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

// ---------------------------------------------------------------- PEDIR
export async function crearPedido(yo: number, body: Record<string, unknown>, urlBase: string | null) {
  const datos = validarPedido(body);
  if ("error" in datos) throw new ErrorHttp(400, datos.error, { campo: datos.campo });
  const pool = obtenerPool();
  const {
    rows: [categoria],
  } = await pool.query<{ nombre_categoria: string }>("SELECT nombre_categoria FROM categorias_materiales WHERE categoria_id = $1", [
    datos.categoriaId,
  ]);
  if (!categoria) throw new ErrorHttp(400, "Esa categoría no existe.", { campo: "categoriaId" });
  const {
    rows: [{ abiertos }],
  } = await pool.query<{ abiertos: number }>(
    "SELECT count(*)::int AS abiertos FROM pedidos_cotizacion WHERE emprendedor_id = $1 AND estado = 'Abierto' AND fecha_limite > now()",
    [yo]
  );
  if (abiertos >= MAX_PEDIDOS_ABIERTOS) {
    throw new ErrorHttp(409, `Ya tienes ${MAX_PEDIDOS_ABIERTOS} pedidos abiertos. Cancela alguno o espera a que venzan.`);
  }
  const vence = fechaLimite(datos.dias);
  const {
    rows: [p],
  } = await pool.query<{ pedido_id: number }>(
    `INSERT INTO pedidos_cotizacion (emprendedor_id, titulo, descripcion, categoria_id, cantidad, unidad, precio_maximo, fecha_limite)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING pedido_id`,
    [yo, datos.titulo, datos.descripcion, datos.categoriaId, datos.cantidad, datos.unidad, datos.precioMaximo, vence]
  );
  after(() =>
    avisarPedidoNuevo(p.pedido_id, yo, datos, categoria.nombre_categoria, urlBase).catch((err) =>
      console.error("⚠️ No se pudo avisar del pedido de cotización:", (err as Error).message)
    )
  );
  return { pedidoId: p.pedido_id, fechaLimite: vence.toISOString() };
}

// Proveedores activos con publicaciones en esa categoría y sin bloqueos de por medio, los que
// publicaron más recientemente primero. Correo como mucho uno al día por proveedor.
async function avisarPedidoNuevo(pedidoId: number, emprendedorId: number, d: DatosPedido, categoria: string, urlBase: string | null) {
  const { rows } = await obtenerPool().query<{ usuario_id: number; correo_hoy: boolean }>(
    `SELECT u.usuario_id,
            EXISTS (SELECT 1 FROM notificaciones n WHERE n.usuario_id = u.usuario_id AND n.tipo = 'PedidoNuevo'
                      AND n.fecha_creacion > now() - interval '24 hours') AS correo_hoy
     FROM usuarios u
     JOIN LATERAL (SELECT max(o.fecha_publicacion) AS ultima FROM ofertas o
                   WHERE o.proveedor_id = u.usuario_id AND o.categoria_id = $2) o ON o.ultima IS NOT NULL
     WHERE u.estado_cuenta = 'Activo' AND lower(u.tipo_rol) = 'proveedor' AND u.usuario_id <> $1
       AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE (b.bloqueador_id = u.usuario_id AND b.bloqueado_id = $1)
                                                OR (b.bloqueador_id = $1 AND b.bloqueado_id = u.usuario_id))
     ORDER BY o.ultima DESC
     LIMIT $3`,
    [emprendedorId, d.categoriaId, MAX_AVISADOS]
  );
  if (!rows.length) return;
  const detalle = `${textoCantidad(d.cantidad, d.unidad)}${d.precioMaximo !== null ? `, hasta ${cordobas(d.precioMaximo)} por unidad` : ""}`;
  await enviarNotificaciones(
    rows.map((f) => ({
      usuarioId: f.usuario_id,
      tipo: "PedidoNuevo",
      referenciaId: pedidoId,
      titulo: `Piden cotización: ${d.titulo}`.slice(0, 120),
      mensaje: `En ${categoria}: ${detalle}. Manda tu precio en la pestaña Pedidos del Mercado.`.slice(0, 300),
      enlace: ENLACE,
      correo: f.correo_hoy
        ? undefined
        : {
            asunto: `Piden cotización de «${d.titulo}» en EntreLazados`,
            titulo: "Un emprendedor busca un material que vendes",
            parrafos: [`«${d.titulo}» (${categoria}): ${detalle}.`, `Tienes ${d.dias} ${d.dias === 1 ? "día" : "días"} para mandar tu precio.`],
            textoBoton: "Ver el pedido",
          },
    })),
    urlBase
  );
}

// ---------------------------------------------------------------- LISTAR
export type Cotizacion = {
  id: number;
  proveedorId: number;
  proveedor: string;
  verificado: boolean;
  precio: number;
  total: number;
  nota: string | null;
  estado: string;
  actualizada: string;
};

const ESTADO_VISIBLE = `CASE WHEN p.estado = 'Abierto' AND p.fecha_limite <= now() THEN 'Cerrado' ELSE p.estado END`;

// Los pedidos del emprendedor, con las cotizaciones de la más barata a la más cara
export async function misPedidos(yo: number) {
  const pool = obtenerPool();
  const { rows: pedidos } = await pool.query(
    `SELECT p.pedido_id AS id, p.titulo, p.descripcion, p.categoria_id AS "categoriaId", c.nombre_categoria AS categoria,
            p.cantidad, p.unidad, p.precio_maximo AS "precioMaximo", p.fecha_limite AS "fechaLimite", ${ESTADO_VISIBLE} AS estado,
            p.creado_en AS "creadoEn",
            (SELECT t.trato_id FROM tratos_cerrados t WHERE t.tipo_origen = 'Cotizacion' AND t.origen_id = p.pedido_id LIMIT 1) AS "tratoId"
     FROM pedidos_cotizacion p JOIN categorias_materiales c ON c.categoria_id = p.categoria_id
     WHERE p.emprendedor_id = $1
     ORDER BY (${ESTADO_VISIBLE} = 'Abierto') DESC, p.creado_en DESC
     LIMIT 50`,
    [yo]
  );
  if (!pedidos.length) return [];
  const { rows: cots } = await pool.query(
    `SELECT k.cotizacion_id AS id, k.pedido_id, k.proveedor_id AS "proveedorId",
            COALESCE(pr.nombre_razon_social, 'Proveedor') AS proveedor, k.precio_unitario AS precio, k.nota, k.estado,
            k.actualizada_en AS actualizada,
            EXISTS (SELECT 1 FROM verificaciones_antifraude v WHERE v.usuario_id = k.proveedor_id AND v.estado_final = 'Verificado') AS verificado
     FROM cotizaciones k
     JOIN usuarios u ON u.usuario_id = k.proveedor_id AND u.estado_cuenta = 'Activo'
     LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = k.proveedor_id
     WHERE k.pedido_id = ANY($1::int[])
     ORDER BY k.precio_unitario, k.actualizada_en`,
    [pedidos.map((p) => p.id)]
  );
  return pedidos.map((p) => {
    const cantidad = Number(p.cantidad);
    return {
      ...p,
      cantidad,
      precioMaximo: num(p.precioMaximo),
      cotizaciones: cots
        .filter((k) => k.pedido_id === p.id)
        .map(
          (k): Cotizacion => ({
            id: k.id,
            proveedorId: k.proveedorId,
            proveedor: k.proveedor,
            verificado: k.verificado,
            precio: Number(k.precio),
            total: totalCompra(Number(k.precio), cantidad),
            nota: k.nota,
            estado: k.estado,
            actualizada: k.actualizada,
          })
        ),
    };
  });
}

// Los pedidos abiertos que un proveedor puede cotizar: sin bloqueos, de cuentas activas, con la
// distancia a quien pide. Filtros opcionales: categoría y distancia máxima (km).
export async function pedidosAbiertos(yo: number, { categoriaId, maxKm }: { categoriaId?: unknown; maxKm?: unknown } = {}) {
  const categoria = categoriaId === undefined || categoriaId === null || categoriaId === "" ? null : enteroPositivo(categoriaId);
  const km = maxKm === undefined || maxKm === null || maxKm === "" ? null : Number(maxKm);
  if (km !== null && !(km > 0)) throw new ErrorHttp(400, "La distancia máxima debe ser un número de km mayor que 0.");
  const { rows } = await obtenerPool().query(
    `SELECT p.pedido_id AS id, p.titulo, p.descripcion, p.categoria_id AS "categoriaId", c.nombre_categoria AS categoria,
            p.cantidad, p.unidad, p.precio_maximo AS "precioMaximo", p.fecha_limite AS "fechaLimite", p.creado_en AS "creadoEn",
            p.emprendedor_id AS "emprendedorId", COALESCE(pe.nombre_razon_social, 'Emprendedor') AS emprendedor,
            d.nombre_departamento AS departamento,
            (SELECT count(*)::int FROM cotizaciones k WHERE k.pedido_id = p.pedido_id) AS cotizaciones,
            mk.precio_unitario AS "miPrecio", mk.nota AS "miNota"
     FROM pedidos_cotizacion p
     JOIN categorias_materiales c ON c.categoria_id = p.categoria_id
     JOIN usuarios u ON u.usuario_id = p.emprendedor_id AND u.estado_cuenta = 'Activo'
     LEFT JOIN perfiles_usuarios pe ON pe.usuario_id = p.emprendedor_id
     LEFT JOIN departamentos d ON d.departamento_id = pe.departamento_id
     LEFT JOIN cotizaciones mk ON mk.pedido_id = p.pedido_id AND mk.proveedor_id = $1
     WHERE p.estado = 'Abierto' AND p.fecha_limite > now() AND p.emprendedor_id <> $1
       AND ($2::int IS NULL OR p.categoria_id = $2)
       AND NOT EXISTS (SELECT 1 FROM bloqueos b WHERE (b.bloqueador_id = p.emprendedor_id AND b.bloqueado_id = $1)
                                                OR (b.bloqueador_id = $1 AND b.bloqueado_id = p.emprendedor_id))
     ORDER BY p.fecha_limite
     LIMIT 100`,
    [yo, categoria]
  );
  const distancias = rows.length ? await distanciasA(yo, rows.map((p) => p.emprendedorId)) : new Map();
  return rows
    .map(({ miPrecio, miNota, ...p }) => {
      const d = distancias.get(p.emprendedorId);
      return {
        ...p,
        cantidad: Number(p.cantidad),
        precioMaximo: num(p.precioMaximo),
        distanciaKm: d ? d.km : null,
        distanciaAproximada: d ? d.aproximada || !d.porCarretera : null,
        miCotizacion: miPrecio === null ? null : { precio: Number(miPrecio), nota: miNota as string | null },
      };
    })
    .filter((p) => km === null || (p.distanciaKm !== null && p.distanciaKm <= km));
}

// ---------------------------------------------------------------- CANCELAR
export async function cancelarPedido(yo: number, idPedido: unknown, urlBase: string | null) {
  const pedidoId = enteroPositivo(idPedido);
  if (!pedidoId) throw new ErrorHttp(404, NO_EXISTE);
  const r = await enTransaccion(async (c) => {
    const {
      rows: [p],
    } = await c.query("SELECT emprendedor_id, titulo, estado, fecha_limite FROM pedidos_cotizacion WHERE pedido_id = $1 FOR UPDATE", [pedidoId]);
    if (!p || p.emprendedor_id !== yo) throw new ErrorHttp(404, NO_EXISTE);
    if (!aceptaCotizaciones({ estado: p.estado, fechaLimite: p.fecha_limite })) throw new ErrorHttp(409, "Ese pedido ya no está abierto.");
    await c.query("UPDATE pedidos_cotizacion SET estado = 'Cancelado' WHERE pedido_id = $1", [pedidoId]);
    const { rows } = await c.query<{ proveedor_id: number }>("SELECT proveedor_id FROM cotizaciones WHERE pedido_id = $1", [pedidoId]);
    return { titulo: p.titulo as string, proveedores: rows.map((f) => f.proveedor_id) };
  });
  if (r.proveedores.length) {
    await enviarNotificaciones(
      r.proveedores.map((id) => ({
        usuarioId: id,
        tipo: "PedidoCerrado",
        referenciaId: pedidoId,
        titulo: `Cancelaron el pedido «${r.titulo}»`.slice(0, 120),
        mensaje: "Quien lo pidió ya no necesita el material. Gracias por mandar tu precio.",
        enlace: ENLACE,
      })),
      urlBase
    );
  }
  return { pedidoId, avisados: r.proveedores.length };
}

// ---------------------------------------------------------------- COTIZAR
export async function cotizar(yo: number, idPedido: unknown, body: Record<string, unknown>, urlBase: string | null) {
  const pedidoId = enteroPositivo(idPedido);
  if (!pedidoId) throw new ErrorHttp(404, NO_EXISTE);
  const r = await enTransaccion(async (c) => {
    // FOR SHARE: que nadie lo cancele ni lo cierre mientras se guarda la cotización
    const {
      rows: [p],
    } = await c.query(
      `SELECT p.emprendedor_id, p.titulo, p.estado, p.fecha_limite, p.precio_maximo, p.cantidad, p.unidad, u.estado_cuenta
       FROM pedidos_cotizacion p JOIN usuarios u ON u.usuario_id = p.emprendedor_id
       WHERE p.pedido_id = $1 FOR SHARE OF p`,
      [pedidoId]
    );
    if (!p || p.estado_cuenta !== "Activo" || p.emprendedor_id === yo) throw new ErrorHttp(404, NO_EXISTE);
    await exigirSinBloqueo(c, yo, p.emprendedor_id);
    if (!aceptaCotizaciones({ estado: p.estado, fechaLimite: p.fecha_limite })) {
      throw new ErrorHttp(409, "Ese pedido ya no recibe cotizaciones.");
    }
    const datos = validarCotizacion(body, num(p.precio_maximo));
    if ("error" in datos) throw new ErrorHttp(400, datos.error, { campo: datos.campo });
    const {
      rows: [k],
    } = await c.query<{ cotizacion_id: number; nueva: boolean }>(
      `INSERT INTO cotizaciones (pedido_id, proveedor_id, precio_unitario, nota) VALUES ($1, $2, $3, $4)
       ON CONFLICT (pedido_id, proveedor_id)
       DO UPDATE SET precio_unitario = EXCLUDED.precio_unitario, nota = EXCLUDED.nota, actualizada_en = now()
       RETURNING cotizacion_id, (xmax = 0) AS nueva`,
      [pedidoId, yo, datos.precio, datos.nota]
    );
    const {
      rows: [{ total: cuantas }],
    } = await c.query<{ total: number }>("SELECT count(*)::int AS total FROM cotizaciones WHERE pedido_id = $1", [pedidoId]);
    const {
      rows: [perfil],
    } = await c.query("SELECT nombre_razon_social FROM perfiles_usuarios WHERE usuario_id = $1", [yo]);
    return {
      cotizacionId: k.cotizacion_id,
      nueva: k.nueva,
      cuantas,
      emprendedorId: p.emprendedor_id as number,
      titulo: p.titulo as string,
      proveedor: (perfil?.nombre_razon_social as string | undefined) || "Un proveedor",
      precio: datos.precio,
      total: totalCompra(datos.precio, Number(p.cantidad)),
    };
  });
  // Agrupado por pedido: si no ha leído el aviso anterior, se actualiza en vez de llenar la campana.
  // Correo solo con la primera cotización del pedido.
  await enviarNotificaciones(
    [
      {
        usuarioId: r.emprendedorId,
        tipo: "CotizacionRecibida",
        referenciaId: pedidoId,
        agrupar: true,
        titulo: `${r.cuantas === 1 ? "Cotización" : `${r.cuantas} cotizaciones`} para «${r.titulo}»`.slice(0, 120),
        mensaje: `${r.proveedor} ${r.nueva ? "te cotizó" : "cambió su precio a"} ${cordobas(r.precio)} por unidad (total ${cordobas(r.total)}).`.slice(0, 300),
        enlace: ENLACE,
        correo:
          r.nueva && r.cuantas === 1
            ? {
                asunto: `Recibiste una cotización para «${r.titulo}»`,
                titulo: "Recibiste una cotización",
                parrafos: [`${r.proveedor} te cotizó «${r.titulo}» a ${cordobas(r.precio)} por unidad (total ${cordobas(r.total)}).`, "Puede que lleguen más: las verás todas en la pestaña Pedidos del Mercado."],
                textoBoton: "Ver las cotizaciones",
              }
            : undefined,
      },
    ],
    urlBase
  );
  return { cotizacionId: r.cotizacionId, nueva: r.nueva, precio: r.precio, total: r.total };
}

// ---------------------------------------------------------------- ELEGIR
// precioVisto: el precio por unidad que mostraba la página. Si el proveedor lo cambió desde entonces
// responde 409 con el precio nuevo y no elige: nadie queda con un trato a un precio que no vio.
// Sin precioVisto (clientes de la API) elige con el precio guardado.
export async function elegirCotizacion(yo: number, idPedido: unknown, idCotizacion: unknown, urlBase: string | null, precioVisto?: unknown) {
  const pedidoId = enteroPositivo(idPedido);
  const cotizacionId = enteroPositivo(idCotizacion);
  if (!pedidoId) throw new ErrorHttp(404, NO_EXISTE);
  if (!cotizacionId) throw new ErrorHttp(400, "Indica qué cotización eliges.", { campo: "cotizacionId" });
  const r = await enTransaccion(async (c) => {
    // Primero el pedido (así dos elecciones a la vez se esperan: la segunda ya lo ve Elegido)
    const {
      rows: [p],
    } = await c.query(
      "SELECT emprendedor_id, titulo, estado, cantidad, unidad FROM pedidos_cotizacion WHERE pedido_id = $1 FOR UPDATE",
      [pedidoId]
    );
    if (!p || p.emprendedor_id !== yo) throw new ErrorHttp(404, NO_EXISTE);
    const impedimento = impedimentoEleccion(p.estado);
    if (impedimento) throw new ErrorHttp(409, impedimento);
    const {
      rows: [k],
    } = await c.query(
      `SELECT k.proveedor_id, k.precio_unitario, u.estado_cuenta, COALESCE(pr.nombre_razon_social, 'el proveedor') AS proveedor
       FROM cotizaciones k JOIN usuarios u ON u.usuario_id = k.proveedor_id
       LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = k.proveedor_id
       WHERE k.cotizacion_id = $1 AND k.pedido_id = $2 FOR UPDATE OF k`,
      [cotizacionId, pedidoId]
    );
    if (!k) throw new ErrorHttp(404, "Esa cotización no existe en este pedido.");
    if (k.estado_cuenta !== "Activo") throw new ErrorHttp(409, "Ese proveedor ya no está activo: elige otra cotización.");
    await exigirSinBloqueo(c, yo, k.proveedor_id);
    const cantidad = Number(p.cantidad);
    const precio = Number(k.precio_unitario);
    if (precioVisto !== undefined && precioVisto !== null && Math.round(Number(precioVisto) * 100) !== Math.round(precio * 100)) {
      throw new ErrorHttp(409, `${k.proveedor} cambió su precio: ahora es ${cordobas(precio)} por unidad. Revísalo y vuelve a elegir.`, { precio });
    }
    const total = totalCompra(precio, cantidad);
    await c.query("UPDATE pedidos_cotizacion SET estado = 'Elegido' WHERE pedido_id = $1", [pedidoId]);
    await c.query("UPDATE cotizaciones SET estado = CASE WHEN cotizacion_id = $1 THEN 'Elegida' ELSE 'NoElegida' END WHERE pedido_id = $2", [
      cotizacionId,
      pedidoId,
    ]);
    const {
      rows: [t],
    } = await c.query<{ trato_id: number }>(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total,
                                    cantidad, unidad_medida, precio_unitario, estado_trato)
       VALUES ($1, $2, 'Cotizacion', $3, $4, $5, $6, $7, $8, 'EnProceso') RETURNING trato_id`,
      [k.proveedor_id, yo, pedidoId, `Cotización: ${p.titulo}`.slice(0, 255), total, cantidad, p.unidad, precio]
    );
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      yo,
      k.proveedor_id,
      `🤝 [Aviso automático de EntreLazados] Elegí tu cotización para «${p.titulo}»: ${textoCantidad(cantidad, p.unidad)} a ${cordobas(precio)} c/u ` +
        `(total ${cordobas(total)}). El trato queda en proceso: acordemos el pago y la entrega.`,
    ]);
    const { rows: otros } = await c.query<{ proveedor_id: number }>(
      "SELECT proveedor_id FROM cotizaciones WHERE pedido_id = $1 AND cotizacion_id <> $2",
      [pedidoId, cotizacionId]
    );
    return {
      tratoId: t.trato_id,
      proveedorId: k.proveedor_id as number,
      proveedor: k.proveedor as string,
      titulo: p.titulo as string,
      precio,
      total,
      otros: otros.map((f) => f.proveedor_id),
    };
  });

  for (const id of [r.proveedorId, yo]) aUsuario(id, "chat:mensaje", { remitenteId: yo, destinatarioId: r.proveedorId });
  await enviarNotificaciones(
    [
      {
        usuarioId: r.proveedorId,
        tipo: "CotizacionElegida",
        referenciaId: r.tratoId,
        titulo: `Eligieron tu cotización: «${r.titulo}»`.slice(0, 120),
        mensaje: `${cordobas(r.precio)} c/u, total ${cordobas(r.total)}. El trato ya está en proceso en tu dashboard.`,
        enlace: "/dashboard",
        correo: {
          asunto: `Eligieron tu cotización para «${r.titulo}»`,
          titulo: "Eligieron tu cotización",
          parrafos: [`Tu precio de ${cordobas(r.precio)} por unidad (total ${cordobas(r.total)}) fue el elegido para «${r.titulo}».`, "Acuerden el pago y la entrega por el chat de EntreLazados."],
          textoBoton: "Ver el trato",
        },
      },
    ],
    urlBase
  );
  if (r.otros.length) {
    after(() =>
      enviarNotificaciones(
        r.otros.map((id) => ({
          usuarioId: id,
          tipo: "CotizacionNoElegida",
          referenciaId: pedidoId,
          titulo: `Eligieron otra cotización: «${r.titulo}»`.slice(0, 120),
          mensaje: "Gracias por mandar tu precio. Te avisaremos de otros pedidos en tus categorías.",
          enlace: ENLACE,
        })),
        urlBase
      ).catch((err) => console.error("⚠️ No se pudo avisar a las cotizaciones no elegidas:", (err as Error).message))
    );
  }
  return { pedidoId, cotizacionId, tratoId: r.tratoId, precio: r.precio, total: r.total, proveedor: r.proveedor };
}

// ---------------------------------------------------------------- CRON
// Pasa a Cerrado los pedidos vencidos y le avisa a quien los pidió
export async function cerrarPedidosVencidos(urlBase: string | null): Promise<number> {
  const { rows } = await obtenerPool().query<{ pedido_id: number; emprendedor_id: number; titulo: string; cotizaciones: number }>(
    `UPDATE pedidos_cotizacion p SET estado = 'Cerrado'
     WHERE p.estado = 'Abierto' AND p.fecha_limite <= now()
     RETURNING p.pedido_id, p.emprendedor_id, p.titulo,
               (SELECT count(*)::int FROM cotizaciones k WHERE k.pedido_id = p.pedido_id) AS cotizaciones`
  );
  if (rows.length) {
    await enviarNotificaciones(
      rows.map((p) => ({
        usuarioId: p.emprendedor_id,
        tipo: "PedidoCerrado",
        referenciaId: p.pedido_id,
        titulo: `Terminó el plazo de «${p.titulo}»`.slice(0, 120),
        mensaje:
          p.cotizaciones === 0
            ? "No llegó ninguna cotización. Puedes pedirlo otra vez con otra categoría o un precio máximo distinto."
            : `Recibiste ${p.cotizaciones === 1 ? "1 cotización" : `${p.cotizaciones} cotizaciones`}. Revísalas en la pestaña Pedidos y escríbele por el chat a quien elijas.`,
        enlace: ENLACE,
      })),
      urlBase
    );
  }
  return rows.length;
}
