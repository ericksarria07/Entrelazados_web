// ==========================================================================
// SEGUIMIENTO DE TRATOS (equivale a servicios/tratos.js)
//
// Cuando una subasta cierra con ganador, o alguien solicita comprar una oferta
// (lib/compras.ts), el trato nace 'Pendiente'. Desde el
// dashboard, el proveedor o el comprador lo avanzan:
//
//   Pendiente ──► EnProceso ──► Completado
//       │             │
//       └─────────────┴──► Cancelado
//
// (también se puede pasar de Pendiente a Completado). Completado y Cancelado son
// finales. COMPLETAR lo confirman las dos partes: la primera que pulsa «Completado» lo pide
// (completado_por, completado_pedido_en; el estado no cambia) y la otra lo confirma o avisa que
// falta algo (faltaAlgo). Si no responde en 7 días, la corrida de cada hora lo completa
// (completarTratosSinRespuesta). En una compra directa, solo el proveedor la acepta (tratos-estados.ts). La otra parte recibe un mensaje automático en el chat, una notificación
// en la campana y un correo.
//
// CALIFICACIONES: con el trato Completado, cada parte califica a la otra una sola
// vez (1 a 5 estrellas y un comentario opcional).
// ==========================================================================
import { after } from "next/server";
import { textoCantidad, totalCompra } from "@/lib/compras-reglas";
import { correoConfigurado, enviarAviso } from "@/lib/correo";
import { enTransaccion, obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";
import { sumarCompra } from "@/lib/inventario";
import { nombreLote } from "@/lib/lotes";
import { enviarNotificaciones } from "@/lib/notificaciones";
import { aUsuario } from "@/lib/tiempo-real";
import { impedimentoPropuesta } from "@/lib/negociacion-reglas";
import { PRECIO_MAXIMO } from "@/lib/ofertas-reglas";
import { cordobas } from "@/lib/utilidades";

// La máquina de estados y el nombre del lote viven en tratos-estados.ts (pruebas unitarias)
import { DIAS_CONFIRMAR, ESTADOS_ORIGEN, type Estado, impedimentoCompra, leerFaltaAlgo, loteDelTrato, pasoCompletar } from "@/lib/tratos-estados";
export { ESTADOS_ORIGEN, loteDelTrato };

const ETIQUETAS: Record<string, string> = {
  Pendiente: "pendiente",
  EnProceso: "en proceso",
  Completado: "completado",
  Cancelado: "cancelado",
};

const LARGO_MAXIMO_MOTIVO = 200;
const LARGO_MAXIMO_COMENTARIO = 300;
const NO_EXISTE = "Ese trato no existe o no participas en él.";


const esEstado = (valor: unknown): valor is Estado => typeof valor === "string" && valor in ESTADOS_ORIGEN;

// Una solicitud de compra que cambia de estado: aceptada, rechazada por el proveedor o retirada
// por quien la hizo. null en los demás cambios, que usan los textos generales.
function respuestaASolicitud(trato: FilaTrato, usuarioId: number, estado: Estado) {
  if (trato.tipo_origen !== "Oferta" || trato.estado_trato !== "Pendiente") return null;
  if (estado === "EnProceso") {
    return {
      etiqueta: "aceptada",
      chat: "✅ [Aviso automático de EntreLazados] Acepté tu solicitud de compra de",
      frase: "aceptó tu solicitud de compra. Acuerden el pago y la entrega por el chat.",
    };
  }
  return trato.proveedor_id === usuarioId
    ? { etiqueta: "rechazada", chat: "❌ [Aviso automático de EntreLazados] No puedo aceptar tu solicitud de compra de", frase: "no aceptó tu solicitud de compra." }
    : { etiqueta: "retirada", chat: "❌ [Aviso automático de EntreLazados] Retiré mi solicitud de compra de", frase: "retiró su solicitud de compra." };
}

const MENSAJE_PEDIDO = `La otra parte marcó el trato como completado. Confírmalo en tu dashboard o avisa si falta algo; si no respondes en ${DIAS_CONFIRMAR} días, se completa solo.`;

function textoDelChat(estado: Estado, lote: string, motivo: string, paso: "pedir" | "confirmar" | null = null) {
  if (paso === "pedir") {
    return `✅ [Aviso automático de EntreLazados] Marqué el trato «${lote}» como completado. Confírmalo en tu dashboard o avísame si falta algo (si no, se completa solo en ${DIAS_CONFIRMAR} días).`;
  }
  if (paso === "confirmar") {
    return `✅ [Aviso automático de EntreLazados] Confirmé que el trato «${lote}» está COMPLETADO. ¡Gracias por cerrar el trato en EntreLazados!`;
  }
  if (estado === "EnProceso") {
    return `🚚 [Aviso automático de EntreLazados] Marqué el trato «${lote}» como EN PROCESO: ya acordamos el pago y la entrega.`;
  }
  if (estado === "Completado") {
    return `✅ [Aviso automático de EntreLazados] Marqué el trato «${lote}» como COMPLETADO. ¡Gracias por cerrar el trato en EntreLazados!`;
  }
  return `❌ [Aviso automático de EntreLazados] Cancelé el trato «${lote}».` + (motivo ? ` Motivo: ${motivo}` : "");
}

type FilaTrato = {
  trato_id: number;
  proveedor_id: number;
  emprendedor_id: number;
  tipo_origen: string;
  descripcion_resumen: string;
  estado_trato: string;
  cantidad?: string | null;
  precio_propuesto?: string | null;
  propuesto_por?: number | null;
  rondas?: number;
  completado_por?: number | null;
};

// Se aceptó una propuesta de precio (lib/negociacion.ts): el precio por unidad y el total acordados
type Acuerdo = { precio: number; total: number };

// Cambia el estado de un trato en el que participa usuarioId. Lanza ErrorHttp (400, 404 o 409).
// Con aceptarPropuesta (solo hacia EnProceso), quien responde acepta la última propuesta de precio
// de la otra parte: puede ser el comprador, aunque una solicitud normal solo la acepta el proveedor.
export async function cambiarEstado(
  { tratoId, usuarioId, estado, motivo }: { tratoId: number; usuarioId: number; estado: unknown; motivo: unknown },
  urlBase: string | null,
  { aceptarPropuesta = false }: { aceptarPropuesta?: boolean } = {}
) {
  if (!esEstado(estado)) throw new ErrorHttp(400, "Estado no válido. Usa EnProceso, Completado o Cancelado.");
  if (!Number.isInteger(tratoId) || tratoId <= 0) throw new ErrorHttp(404, NO_EXISTE);
  const motivoLimpio = estado === "Cancelado" && typeof motivo === "string" ? motivo.trim().slice(0, LARGO_MAXIMO_MOTIVO) : "";

  if (aceptarPropuesta && estado !== "EnProceso") throw new ErrorHttp(400, "Aceptar una propuesta deja el trato en proceso.");

  const { trato, contraparteId, acuerdo, paso } = await enTransaccion(async (c) => {
    // En una compra directa se bloquea primero la publicación, en el mismo orden que al pedir la
    // compra y al eliminar la cuenta: aceptar o cancelar cambia su cantidad disponible
    const {
      rows: [origen],
    } = await c.query<{ tipo_origen: string; origen_id: number | null }>(
      "SELECT tipo_origen, origen_id FROM tratos_cerrados WHERE trato_id = $1 AND (proveedor_id = $2 OR emprendedor_id = $2)",
      [tratoId, usuarioId]
    );
    const {
      rows: [oferta],
    } =
      origen?.tipo_origen === "Oferta" && origen.origen_id
        ? await c.query<{ cantidad_disponible: string | null; unidad_medida: string }>(
            "SELECT cantidad_disponible, unidad_medida FROM ofertas WHERE oferta_id = $1 FOR UPDATE",
            [origen.origen_id]
          )
        : { rows: [] };
    // FOR UPDATE: si las dos partes pulsan a la vez, la segunda ve el estado ya cambiado
    const {
      rows: [trato],
    } = await c.query<FilaTrato>(
      `SELECT trato_id, proveedor_id, emprendedor_id, tipo_origen, descripcion_resumen, estado_trato, cantidad,
              precio_propuesto, propuesto_por, rondas, completado_por
       FROM tratos_cerrados
       WHERE trato_id = $1 AND (proveedor_id = $2 OR emprendedor_id = $2)
       FOR UPDATE`,
      [tratoId, usuarioId]
    );
    // Mismo mensaje si no existe o si es de otros: no se revela qué tratos existen
    if (!trato) throw new ErrorHttp(404, NO_EXISTE);
    if (trato.estado_trato === estado) throw new ErrorHttp(409, `El trato ya está ${ETIQUETAS[estado]}.`);
    if (!ESTADOS_ORIGEN[estado].includes(trato.estado_trato)) {
      throw new ErrorHttp(409, `Este trato ya está ${ETIQUETAS[trato.estado_trato] || trato.estado_trato} y no se puede cambiar.`);
    }
    const hayPropuesta = trato.precio_propuesto !== null && trato.precio_propuesto !== undefined;
    let acuerdo: Acuerdo | null = null;
    if (aceptarPropuesta) {
      const impedimento = impedimentoPropuesta(
        {
          estado: trato.estado_trato,
          tipoOrigen: trato.tipo_origen,
          precioPropuesto: hayPropuesta ? Number(trato.precio_propuesto) : null,
          propuestoPor: trato.propuesto_por ?? null,
          rondas: trato.rondas ?? 0,
        },
        "aceptar",
        usuarioId
      );
      if (impedimento) throw new ErrorHttp(409, impedimento);
      const precio = Number(trato.precio_propuesto);
      acuerdo = { precio, total: totalCompra(precio, Number(trato.cantidad)) };
      if (acuerdo.total > PRECIO_MAXIMO || acuerdo.total <= 0) throw new ErrorHttp(400, "Con ese precio el total no es válido.");
    } else {
      const impedimento = trato.tipo_origen === "Oferta" && impedimentoCompra(trato.estado_trato, estado, trato.proveedor_id === usuarioId);
      if (impedimento) throw new ErrorHttp(409, impedimento);
      // Con una propuesta de precio esperando respuesta, aceptar la solicitud sería aceptar a ciegas un precio
      if (estado === "EnProceso" && trato.tipo_origen === "Oferta" && trato.estado_trato === "Pendiente" && hayPropuesta) {
        throw new ErrorHttp(409, "Primero responde la propuesta de precio: acéptala, recházala o contraoferta.");
      }
    }
    // Completar: la primera parte lo pide y la segunda lo confirma
    let paso: "pedir" | "confirmar" | null = null;
    if (estado === "Completado") {
      const r = pasoCompletar(trato.completado_por, usuarioId);
      if (typeof r === "object") throw new ErrorHttp(409, r.error);
      paso = r;
    }
    // Cantidad disponible: baja al aceptar la solicitud y vuelve si se cancela después de aceptarla
    if (oferta && oferta.cantidad_disponible !== null && trato.cantidad) {
      const disponible = Number(oferta.cantidad_disponible);
      const pedida = Number(trato.cantidad);
      if (estado === "EnProceso") {
        if (pedida > disponible) {
          throw new ErrorHttp(
            409,
            `Solo te quedan ${textoCantidad(disponible, oferta.unidad_medida)}: no alcanza para esta solicitud. Recházala o cambia la cantidad disponible de tu publicación.`
          );
        }
        await c.query("UPDATE ofertas SET cantidad_disponible = cantidad_disponible - $1 WHERE oferta_id = $2", [pedida, origen.origen_id]);
      } else if (estado === "Cancelado" && trato.estado_trato === "EnProceso") {
        await c.query("UPDATE ofertas SET cantidad_disponible = cantidad_disponible + $1 WHERE oferta_id = $2", [pedida, origen.origen_id]);
      }
    }
    if (paso === "pedir") {
      await c.query("UPDATE tratos_cerrados SET completado_por = $1, completado_pedido_en = now() WHERE trato_id = $2", [usuarioId, tratoId]);
    } else {
      // Cualquier otro cambio (confirmar, en proceso, cancelar) borra la petición de completar
      await c.query("UPDATE tratos_cerrados SET estado_trato = $1, completado_por = NULL, completado_pedido_en = NULL WHERE trato_id = $2", [
        estado,
        tratoId,
      ]);
      // Confirmado: lo comprado entra solo al inventario del taller (lib/inventario.ts)
      if (paso === "confirmar") await sumarCompra(c, tratoId);
    }
    if (acuerdo) {
      await c.query(
        `UPDATE tratos_cerrados SET precio_unitario = $1, monto_total = $2, precio_propuesto = NULL, propuesto_por = NULL WHERE trato_id = $3`,
        [acuerdo.precio, acuerdo.total, tratoId]
      );
    } else if (estado === "Cancelado" && hayPropuesta) {
      await c.query("UPDATE tratos_cerrados SET precio_propuesto = NULL, propuesto_por = NULL WHERE trato_id = $1", [tratoId]);
    }
    const contraparteId = trato.proveedor_id === usuarioId ? trato.emprendedor_id : trato.proveedor_id;
    const lote = loteDelTrato(trato.descripcion_resumen);
    const solicitud = respuestaASolicitud(trato, usuarioId, estado);
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      usuarioId,
      contraparteId,
      acuerdo
        ? `🤝 [Aviso automático de EntreLazados] Acepto el precio de ${cordobas(acuerdo.precio)} c/u por «${lote}» (total ${cordobas(acuerdo.total)}). ` +
            "El trato queda en proceso: acordemos el pago y la entrega."
        : solicitud
          ? `${solicitud.chat} «${lote}».` + (motivoLimpio ? ` Motivo: ${motivoLimpio}` : "")
          : textoDelChat(estado, lote, motivoLimpio, paso),
    ]);
    return { trato, contraparteId, acuerdo, paso };
  });

  // El correo va después de responder: si falla, el cambio igual queda hecho
  if (correoConfigurado()) {
    after(() =>
      avisarPorCorreo({ trato, usuarioId, contraparteId, estado, motivo: motivoLimpio, acuerdo, paso }, urlBase).catch((err) =>
        console.error("⚠️ Aviso de trato no enviado:", err.message)
      )
    );
  }
  for (const id of [contraparteId, usuarioId]) aUsuario(id, "chat:mensaje", { remitenteId: usuarioId, destinatarioId: contraparteId });
  const lote = loteDelTrato(trato.descripcion_resumen);
  const solicitud = respuestaASolicitud(trato, usuarioId, estado);
  const conMotivo = motivoLimpio ? ` Motivo: ${motivoLimpio}` : "";
  await enviarNotificaciones(
    [
      {
        usuarioId: contraparteId,
        tipo: "TratoActualizado",
        referenciaId: tratoId,
        titulo: acuerdo
          ? `Precio aceptado: «${lote}»`
          : solicitud
            ? `Solicitud ${solicitud.etiqueta}: «${lote}»`
            : paso === "pedir"
              ? `Confirma el trato «${lote}»`
              : `Trato «${lote}»: ${ETIQUETAS[estado]}`,
        mensaje: acuerdo
          ? `La otra parte aceptó ${cordobas(acuerdo.precio)} c/u (total ${cordobas(acuerdo.total)}). El trato queda en proceso.`
          : solicitud ? `La otra parte ${solicitud.frase}${conMotivo}` : paso === "pedir" ? MENSAJE_PEDIDO : {
          EnProceso: "La otra parte marcó el trato como en proceso: ya acordaron el pago y la entrega.",
          Completado: "La otra parte confirmó que el trato está completado. Ya podés calificarla.",
          Cancelado: "La otra parte canceló el trato." + conMotivo,
        }[estado],
        enlace: "/dashboard",
      },
    ],
    urlBase
  );
  return {
    tratoId,
    estadoAnterior: trato.estado_trato,
    // Al pedirlo, el trato sigue como estaba hasta que la otra parte confirme
    estado: paso === "pedir" ? trato.estado_trato : estado,
    confirmacion: paso === "pedir" ? ("pedida" as const) : paso === "confirmar" ? ("confirmada" as const) : null,
    contraparteId,
    solicitud: solicitud?.etiqueta ?? null,
    acuerdo,
  };
}

async function avisarPorCorreo(
  {
    trato,
    usuarioId,
    contraparteId,
    estado,
    motivo,
    acuerdo,
    paso,
  }: { trato: FilaTrato; usuarioId: number; contraparteId: number; estado: Estado; motivo: string; acuerdo: Acuerdo | null; paso: "pedir" | "confirmar" | null },
  urlBase: string | null
) {
  const { rows } = await obtenerPool().query<{ usuario_id: number; correo_electronico: string; nombre: string }>(
    `SELECT u.usuario_id, u.correo_electronico, COALESCE(p.nombre_razon_social, '') AS nombre
     FROM usuarios u LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id
     WHERE u.usuario_id = ANY($1)`,
    [[usuarioId, contraparteId]]
  );
  const quien = rows.find((u) => u.usuario_id === usuarioId);
  const destino = rows.find((u) => u.usuario_id === contraparteId);
  if (!destino) return;
  const lote = loteDelTrato(trato.descripcion_resumen);
  const nombre = quien?.nombre || (trato.proveedor_id === usuarioId ? "El proveedor" : "El comprador");
  const solicitud = respuestaASolicitud(trato, usuarioId, estado);
  const etiqueta = acuerdo
    ? "Precio aceptado"
    : solicitud
      ? `Solicitud ${solicitud.etiqueta}`
      : paso === "pedir"
        ? "Confirma el trato"
        : `Trato ${ETIQUETAS[estado]}`;
  const parrafos = acuerdo
    ? [
        `${nombre} aceptó ${cordobas(acuerdo.precio)} por unidad para «${lote}» (total ${cordobas(acuerdo.total)}).`,
        "El trato queda en proceso: acuerden el pago y la entrega por el chat.",
      ]
    : solicitud ? [`Sobre «${lote}»: ${nombre} ${solicitud.frase}`, ...(motivo ? [`Motivo: ${motivo}`] : [])] : paso === "pedir" ? [
        `${nombre} marcó el trato «${lote}» como completado.`,
        `Confírmalo en Mis tratos, o avisa con «Falta algo» si todavía falta entregar o pagar. Si no respondes en ${DIAS_CONFIRMAR} días, se completa solo.`,
      ] : {
    EnProceso: [`${nombre} marcó el trato «${lote}» como en proceso: ya acordaron el pago y la entrega.`],
    Completado: [`${nombre} confirmó que el trato «${lote}» está completado.`, "Ya pueden calificarse en Mis tratos."],
    Cancelado: [
      `${nombre} canceló el trato «${lote}».`,
      ...(motivo ? [`Motivo: ${motivo}`] : []),
      "Si no estabas de acuerdo, escríbele por el chat de EntreLazados.",
    ],
  }[estado];
  await enviarAviso(destino.correo_electronico, {
    asunto: `${etiqueta}: ${lote}`,
    titulo: etiqueta,
    parrafos,
    boton: urlBase ? { texto: "Ver mis tratos", enlace: `${urlBase}/dashboard` } : null,
  });
}

// «Falta algo»: quien no marcó el trato como completado lo rechaza con un motivo. La petición se
// borra y el trato sigue abierto. Lanza ErrorHttp (400, 404 o 409).
export async function faltaAlgo({ tratoId, usuarioId, motivo }: { tratoId: number; usuarioId: number; motivo: unknown }, urlBase: string | null) {
  if (!Number.isInteger(tratoId) || tratoId <= 0) throw new ErrorHttp(404, NO_EXISTE);
  const leido = leerFaltaAlgo(motivo);
  if ("error" in leido) throw new ErrorHttp(400, leido.error, { campo: "motivo" });
  const r = await enTransaccion(async (c) => {
    const {
      rows: [t],
    } = await c.query<FilaTrato & { completado_pedido_en: Date | null }>(
      `SELECT trato_id, proveedor_id, emprendedor_id, descripcion_resumen, estado_trato, completado_por, completado_pedido_en
       FROM tratos_cerrados WHERE trato_id = $1 AND (proveedor_id = $2 OR emprendedor_id = $2) FOR UPDATE`,
      [tratoId, usuarioId]
    );
    if (!t) throw new ErrorHttp(404, NO_EXISTE);
    if (!t.completado_pedido_en || !["Pendiente", "EnProceso"].includes(t.estado_trato)) {
      throw new ErrorHttp(409, "Nadie marcó este trato como completado: no hay nada que responder.");
    }
    if (t.completado_por === usuarioId) throw new ErrorHttp(409, "Lo marcaste tú: espera a que la otra parte responda.");
    await c.query("UPDATE tratos_cerrados SET completado_por = NULL, completado_pedido_en = NULL WHERE trato_id = $1", [tratoId]);
    const contraparteId = t.proveedor_id === usuarioId ? t.emprendedor_id : t.proveedor_id;
    const lote = loteDelTrato(t.descripcion_resumen);
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      usuarioId,
      contraparteId,
      `⚠️ [Aviso automático de EntreLazados] Todavía no doy por completado el trato «${lote}». Falta: ${leido.motivo}`,
    ]);
    return { contraparteId, lote };
  });
  for (const id of [r.contraparteId, usuarioId]) aUsuario(id, "chat:mensaje", { remitenteId: usuarioId, destinatarioId: r.contraparteId });
  const mensaje = `La otra parte dice que todavía falta algo: ${leido.motivo}`;
  await enviarNotificaciones(
    [
      {
        usuarioId: r.contraparteId,
        tipo: "TratoActualizado",
        referenciaId: tratoId,
        titulo: `Falta algo: «${r.lote}»`.slice(0, 120),
        mensaje: mensaje.slice(0, 300),
        enlace: "/dashboard",
        correo: { asunto: `Falta algo en el trato «${r.lote}»`, titulo: "Todavía falta algo", parrafos: [mensaje, "El trato sigue abierto: hablen por el chat."], textoBoton: "Ver mis tratos" },
      },
    ],
    urlBase
  );
  return { tratoId, contraparteId: r.contraparteId };
}

// La corrida de cada hora: completa los tratos que alguien marcó hace más de 7 días sin que la otra
// parte respondiera. Deja el aviso en el chat y avisa a las dos partes.
export async function completarTratosSinRespuesta(urlBase: string | null): Promise<number> {
  const { rows } = await obtenerPool().query<{ trato_id: number; proveedor_id: number; emprendedor_id: number; descripcion_resumen: string; pidio: number | null }>(
    `WITH vencidos AS (
       SELECT trato_id, completado_por FROM tratos_cerrados
       WHERE completado_pedido_en <= now() - make_interval(days => $1) AND estado_trato IN ('Pendiente', 'EnProceso')
       FOR UPDATE SKIP LOCKED
     )
     UPDATE tratos_cerrados t SET estado_trato = 'Completado', completado_por = NULL, completado_pedido_en = NULL
     FROM vencidos v WHERE t.trato_id = v.trato_id
     RETURNING t.trato_id, t.proveedor_id, t.emprendedor_id, t.descripcion_resumen, v.completado_por AS pidio`,
    [DIAS_CONFIRMAR]
  );
  if (!rows.length) return 0;
  const pool = obtenerPool();
  for (const t of rows) {
    // Lo comprado entra solo al inventario del taller; si falla, el trato igual queda completado
    await enTransaccion((c) => sumarCompra(c, t.trato_id)).catch((err) => console.error("⚠️ Inventario no actualizado:", err.message));
    const lote = loteDelTrato(t.descripcion_resumen);
    const remitente = t.pidio ?? t.proveedor_id;
    const destinatario = remitente === t.proveedor_id ? t.emprendedor_id : t.proveedor_id;
    await pool.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      remitente,
      destinatario,
      `✅ [Aviso automático de EntreLazados] El trato «${lote}» se completó solo: pasaron ${DIAS_CONFIRMAR} días sin respuesta. Ya pueden calificarse.`,
    ]);
  }
  await enviarNotificaciones(
    rows.flatMap((t) =>
      [t.proveedor_id, t.emprendedor_id].map((usuarioId) => ({
        usuarioId,
        tipo: "TratoActualizado",
        referenciaId: t.trato_id,
        titulo: `Trato «${loteDelTrato(t.descripcion_resumen)}»: completado`.slice(0, 120),
        mensaje: `Se completó solo: pasaron ${DIAS_CONFIRMAR} días desde que se marcó sin respuesta. Ya pueden calificarse.`,
        enlace: "/dashboard",
      }))
    ),
    urlBase
  );
  return rows.length;
}

// Califica a la otra parte de un trato completado. Lanza ErrorHttp (400, 404 o 409).
export async function calificar(
  { tratoId, usuarioId, puntuacion, comentario }: { tratoId: number; usuarioId: number; puntuacion: unknown; comentario: unknown },
  urlBase: string | null
) {
  const estrellas = Number(puntuacion);
  if (!Number.isInteger(estrellas) || estrellas < 1 || estrellas > 5) throw new ErrorHttp(400, "La calificación debe ser de 1 a 5 estrellas.");
  if (!Number.isInteger(tratoId) || tratoId <= 0) throw new ErrorHttp(404, NO_EXISTE);
  const comentarioLimpio = typeof comentario === "string" ? comentario.trim().slice(0, LARGO_MAXIMO_COMENTARIO) : "";

  const resultado = await enTransaccion(async (c) => {
    const {
      rows: [trato],
    } = await c.query<FilaTrato>(
      `SELECT trato_id, proveedor_id, emprendedor_id, tipo_origen, descripcion_resumen, estado_trato
       FROM tratos_cerrados
       WHERE trato_id = $1 AND (proveedor_id = $2 OR emprendedor_id = $2)
       FOR UPDATE`,
      [tratoId, usuarioId]
    );
    if (!trato) throw new ErrorHttp(404, NO_EXISTE);
    if (trato.estado_trato !== "Completado") throw new ErrorHttp(409, "Solo podés calificar un trato completado.");
    const calificadoId = trato.proveedor_id === usuarioId ? trato.emprendedor_id : trato.proveedor_id;
    // ON CONFLICT: la llave única (trato, autor) impide calificar dos veces
    const insertada = await c.query(
      `INSERT INTO calificaciones (trato_id, autor_id, calificado_id, puntuacion, comentario)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT ON CONSTRAINT uq_calificaciones_trato_autor DO NOTHING`,
      [tratoId, usuarioId, calificadoId, estrellas, comentarioLimpio || null]
    );
    if (!insertada.rowCount) throw new ErrorHttp(409, "Ya calificaste este trato.");
    const lote = loteDelTrato(trato.descripcion_resumen);
    await c.query("INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3)", [
      usuarioId,
      calificadoId,
      `⭐ [Aviso automático de EntreLazados] Califiqué el trato «${lote}» con ${estrellas} de 5 estrellas.` +
        (comentarioLimpio ? ` Comentario: ${comentarioLimpio}` : ""),
    ]);
    return { tratoId, puntuacion: estrellas, calificadoId, lote };
  });

  const { lote, ...respuesta } = resultado;
  for (const id of [respuesta.calificadoId, usuarioId]) {
    aUsuario(id, "chat:mensaje", { remitenteId: usuarioId, destinatarioId: respuesta.calificadoId });
  }
  await enviarNotificaciones(
    [
      {
        usuarioId: respuesta.calificadoId,
        tipo: "CalificacionRecibida",
        referenciaId: tratoId,
        titulo: `Te calificaron con ${"★".repeat(estrellas)}${"☆".repeat(5 - estrellas)}`,
        mensaje: `Por el trato «${lote}».` + (comentarioLimpio ? ` "${comentarioLimpio}"` : ""),
        enlace: "/perfil",
      },
    ],
    urlBase
  );
  return respuesta;
}

// Datos del comprobante de un trato (/comprobante). Lo pueden ver las dos partes
// y el administrador; a cualquier otra persona se le responde 404.
export async function comprobante({ tratoId, usuarioId, esAdmin = false }: { tratoId: number; usuarioId: number; esAdmin?: boolean }) {
  if (!Number.isInteger(tratoId) || tratoId <= 0) throw new ErrorHttp(404, NO_EXISTE);
  const pool = obtenerPool();
  const {
    rows: [t],
  } = await pool.query(
    `SELECT trato_id, proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total, estado_trato, fecha_cierre,
            cantidad, unidad_medida, precio_unitario, precio_lista
     FROM tratos_cerrados WHERE trato_id = $1`,
    [tratoId]
  );
  if (!t || (!esAdmin && t.proveedor_id !== usuarioId && t.emprendedor_id !== usuarioId)) throw new ErrorHttp(404, NO_EXISTE);
  // El comprobante trae correo, teléfono, dirección y RUC: no basta con enviar una solicitud de
  // compra para verlos. Si se canceló, no se sabe si llegó a aceptarse: va sin esos datos.
  // Las cotizaciones elegidas traen cantidad y precio igual que una compra directa, pero nacen ya en proceso
  const esCompra = t.tipo_origen === "Oferta";
  const conDetalle = esCompra || t.tipo_origen === "Cotizacion";
  if (esCompra && t.estado_trato === "Pendiente" && !esAdmin) {
    throw new ErrorHttp(409, "El comprobante estará disponible cuando el proveedor acepte la solicitud.");
  }
  const conContacto = esAdmin || !esCompra || t.estado_trato !== "Cancelado";
  const { rows: partes } = await pool.query(
    `SELECT u.usuario_id, CASE WHEN u.eliminada_en IS NULL THEN u.correo_electronico END AS correo_electronico,
            p.nombre_razon_social, p.telefono_whatsapp, p.direccion_exacta,
            d.nombre_departamento, prov.numero_ruc, prov.nombre_comercial, emp.nombre_marca
     FROM usuarios u
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id
     LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
     LEFT JOIN proveedores prov ON prov.usuario_id = u.usuario_id
     LEFT JOIN emprendedores emp ON emp.usuario_id = u.usuario_id
     WHERE u.usuario_id = ANY($1)`,
    [[t.proveedor_id, t.emprendedor_id]]
  );
  const parte = (id: number, rol: "Proveedor" | "Emprendedor") => {
    const f = partes.find((x) => x.usuario_id === id) || {};
    return {
      id,
      rol,
      nombre: f.nombre_razon_social || "Usuario eliminado",
      nombreComercial: (rol === "Proveedor" ? f.nombre_comercial : f.nombre_marca) || null,
      ruc: (conContacto && rol === "Proveedor" && f.numero_ruc) || null,
      correo: (conContacto && f.correo_electronico) || null,
      telefono: (conContacto && f.telefono_whatsapp) || null,
      departamento: f.nombre_departamento || null,
      direccion: (conContacto && f.direccion_exacta) || null,
    };
  };

  let subasta = null;
  if (t.tipo_origen === "Subasta" && t.origen_id) {
    const {
      rows: [s],
    } = await pool.query(
      `SELECT s.subasta_id, s.titulo_lote, s.precio_base, s.fecha_inicio, s.fecha_fin, c.nombre_categoria,
              (SELECT count(*)::int FROM pujas p WHERE p.subasta_id = s.subasta_id) AS pujas
       FROM subastas s LEFT JOIN categorias_materiales c ON c.categoria_id = s.categoria_id
       WHERE s.subasta_id = $1`,
      [t.origen_id]
    );
    if (s) {
      subasta = {
        id: s.subasta_id,
        lote: nombreLote(s.titulo_lote),
        categoria: s.nombre_categoria || null,
        precioBase: Number(s.precio_base),
        pujas: s.pujas,
        inicio: s.fecha_inicio,
        cierre: s.fecha_fin,
      };
    }
  }

  return {
    folio: `EL-${String(t.trato_id).padStart(6, "0")}`,
    tratoId: t.trato_id,
    origen: t.tipo_origen,
    concepto: subasta ? subasta.lote : loteDelTrato(t.descripcion_resumen),
    monto: Number(t.monto_total),
    moneda: "NIO",
    estado: t.estado_trato,
    fechaCierre: t.fecha_cierre,
    emitido: new Date(),
    proveedor: parte(t.proveedor_id, "Proveedor"),
    comprador: parte(t.emprendedor_id, "Emprendedor"),
    subasta,
    compra: conDetalle
      ? {
          cantidad: Number(t.cantidad),
          unidad: t.unidad_medida as string,
          precioUnitario: Number(t.precio_unitario),
          // Solo si se negoció otro precio: el que tenía la publicación al pedirla
          precioLista: t.precio_lista !== null && Number(t.precio_lista) !== Number(t.precio_unitario) ? Number(t.precio_lista) : null,
        }
      : null,
  };
}
