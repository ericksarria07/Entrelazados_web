// ==========================================================================
// DESCARGAR MIS DATOS (GET /api/cuenta/datos): todo lo que el sitio guarda de una persona.
// Nunca lleva la contraseña ni los enlaces de un solo uso. De las otras personas solo va el
// nombre, que ya se ve en el chat y en los tratos.
// ==========================================================================
import { textoAccion } from "@/lib/bitacora-reglas";
import { obtenerPool } from "@/lib/db";
import { ErrorHttp } from "@/lib/http";

export async function misDatos(usuarioId: number) {
  const pool = obtenerPool();
  const lista = async (sql: string) => (await pool.query(sql, [usuarioId])).rows;
  const nombre = (columna: string) => `(SELECT nombre_razon_social FROM perfiles_usuarios WHERE usuario_id = ${columna})`;

  const [cuenta] = await lista(
    `SELECT u.correo_electronico AS correo, u.tipo_rol AS rol, u.estado_cuenta AS estado, u.fecha_registro AS "fechaRegistro",
            u.correo_verificado AS "correoConfirmado", u.terminos_version AS "terminosVersion", u.terminos_aceptados_en AS "terminosAceptadosEn",
            u.avisos_chat_correo AS "avisosChatPorCorreo", u.avisos_reposicion_correo AS "avisosReposicionPorCorreo", u.ultimo_aviso_chat AS "ultimoAvisoChat",
            u.dos_pasos_metodo AS "verificacionDosPasos",
            u.motivo_suspension AS "motivoSuspension", u.suspendida_en AS "suspendidaEn", u.suspendida_hasta AS "suspendidaHasta",
            p.nombre_razon_social AS nombre, p.telefono_whatsapp AS telefono, d.nombre_departamento AS departamento,
            p.direccion_exacta AS direccion, p.foto_perfil_url AS foto, p.latitud, p.longitud
     FROM usuarios u
     LEFT JOIN perfiles_usuarios p ON p.usuario_id = u.usuario_id
     LEFT JOIN departamentos d ON d.departamento_id = p.departamento_id
     WHERE u.usuario_id = $1`
  );
  if (!cuenta) throw new ErrorHttp(404, "Usuario no encontrado.");

  return {
    generado: new Date().toISOString(),
    cuenta,
    proveedor:
      (
        await lista(
          `SELECT numero_ruc AS ruc, nombre_comercial AS "nombreComercial", tipo_materia_prima_principal AS "materiaPrima",
                  descripcion_empresa AS descripcion FROM proveedores WHERE usuario_id = $1`
        )
      )[0] ?? null,
    emprendedor:
      (
        await lista(
          `SELECT nombre_marca AS marca, especialidad_calzado AS especialidad, capacidad_produccion_mensual AS "capacidadMensual"
           FROM emprendedores WHERE usuario_id = $1`
        )
      )[0] ?? null,
    verificacion:
      (
        await lista(
          `SELECT estado_final AS estado, correo_confirmado AS "correoConfirmado", cedula_ruc_subido AS "cedulaORucSubido",
                  ubicacion_confirmada AS "ubicacionConfirmada", whatsapp_verificado AS "whatsappVerificado",
                  foto_identidad_url IS NOT NULL AS "guardamosFotoIdentidad", foto_selfie_url IS NOT NULL AS "guardamosSelfie",
                  enviada_en AS "documentosEnviados", revisada_en AS "documentosRevisados", motivo_rechazo AS "motivoRechazo",
                  fecha_actualizacion AS fecha
           FROM verificaciones_antifraude WHERE usuario_id = $1`
        )
      )[0] ?? null,
    publicaciones: await lista(
      `SELECT o.titulo_material AS titulo, o.descripcion, c.nombre_categoria AS categoria, o.precio, o.unidad_medida AS unidad,
              o.escalones_precio AS "preciosPorCantidad",
              o.fecha_publicacion AS fecha, ARRAY(SELECT foto_url FROM fotos_ofertas f WHERE f.oferta_id = o.oferta_id ORDER BY foto_id) AS fotos
       FROM ofertas o LEFT JOIN categorias_materiales c ON c.categoria_id = o.categoria_id
       WHERE o.proveedor_id = $1 ORDER BY o.oferta_id`
    ),
    subastas: await lista(
      `SELECT titulo_lote AS lote, precio_base AS "precioBase", precio_actual AS "precioFinal", estado, fecha_inicio AS inicio, fecha_fin AS cierre
       FROM subastas WHERE proveedor_id = $1 ORDER BY subasta_id`
    ),
    pujas: await lista(
      `SELECT s.titulo_lote AS lote, p.monto_puja AS monto, p.fecha_puja AS fecha
       FROM pujas p JOIN subastas s ON s.subasta_id = p.subasta_id WHERE p.emprendedor_id = $1 ORDER BY p.puja_id`
    ),
    tratos: await lista(
      `SELECT trato_id AS numero, CASE WHEN proveedor_id = $1 THEN 'venta' ELSE 'compra' END AS tipo, descripcion_resumen AS concepto,
              ${nombre("CASE WHEN proveedor_id = $1 THEN emprendedor_id ELSE proveedor_id END")} AS "otraPersona",
              cantidad, unidad_medida AS unidad, precio_unitario AS "precioUnitario", monto_total AS total, estado_trato AS estado, fecha_cierre AS fecha
       FROM tratos_cerrados WHERE proveedor_id = $1 OR emprendedor_id = $1 ORDER BY trato_id`
    ),
    calificaciones: await lista(
      `SELECT CASE WHEN autor_id = $1 THEN 'hecha' ELSE 'recibida' END AS tipo, trato_id AS trato,
              ${nombre("CASE WHEN autor_id = $1 THEN calificado_id ELSE autor_id END")} AS "otraPersona",
              puntuacion, comentario, fecha_calificacion AS fecha
       FROM calificaciones WHERE autor_id = $1 OR calificado_id = $1 ORDER BY calificacion_id`
    ),
    mensajes: await lista(
      `SELECT CASE WHEN remitente_id = $1 THEN 'enviado' ELSE 'recibido' END AS tipo,
              ${nombre("CASE WHEN remitente_id = $1 THEN destinatario_id ELSE remitente_id END")} AS "otraPersona",
              contenido_texto AS texto, fecha_envio AS fecha,
              CASE WHEN foto_url IS NOT NULL THEN '/api/chat/foto/' || mensaje_id END AS foto
       FROM mensajes_chat WHERE remitente_id = $1 OR destinatario_id = $1 ORDER BY mensaje_id`
    ),
    favoritos: await lista(
      `SELECT o.titulo_material AS titulo, f.fecha_guardado AS fecha
       FROM favoritos f JOIN ofertas o ON o.oferta_id = f.oferta_id WHERE f.usuario_id = $1 ORDER BY f.fecha_guardado`
    ),
    alertas: await lista(
      `SELECT a.palabra_clave AS "palabraClave", c.nombre_categoria AS categoria, a.precio_maximo AS "precioMaximo", a.fecha_creacion AS fecha
       FROM alertas_busqueda a LEFT JOIN categorias_materiales c ON c.categoria_id = a.categoria_id WHERE a.usuario_id = $1 ORDER BY a.alerta_id`
    ),
    proveedoresQueSigo: await lista(
      `SELECT COALESCE(pr.nombre_razon_social, 'Proveedor') AS proveedor, s.creado_en AS desde
       FROM seguimientos s LEFT JOIN perfiles_usuarios pr ON pr.usuario_id = s.proveedor_id WHERE s.seguidor_id = $1 ORDER BY s.creado_en`
    ),
    pedidosDeCotizacion: await lista(
      `SELECT p.titulo, p.descripcion, c.nombre_categoria AS categoria, p.cantidad, p.unidad, p.precio_maximo AS "precioMaximo",
              p.estado, p.creado_en AS fecha, p.fecha_limite AS "fechaLimite",
              (SELECT count(*)::int FROM cotizaciones k WHERE k.pedido_id = p.pedido_id) AS "cotizacionesRecibidas"
       FROM pedidos_cotizacion p JOIN categorias_materiales c ON c.categoria_id = p.categoria_id WHERE p.emprendedor_id = $1 ORDER BY p.pedido_id`
    ),
    comprasEnGrupo: await lista(
      `SELECT o.titulo_material AS publicacion, x.cantidad AS "miCantidad", g.cantidad_meta AS meta, g.precio_meta AS "precioMeta",
              g.estado, g.creador_id = $1 AS "laAbri", x.unido_en AS fecha
       FROM compras_grupo_participantes x JOIN compras_grupo g ON g.grupo_id = x.grupo_id JOIN ofertas o ON o.oferta_id = g.oferta_id
       WHERE x.usuario_id = $1 ORDER BY x.unido_en`
    ),
    // Lo que el taller usa por par o pieza en la calculadora (solo lo distinto del ejemplo)
    consumosCalculadora: await lista(
      `SELECT producto, material, cantidad AS "porParOPieza", actualizado_en AS fecha
       FROM consumos_taller WHERE usuario_id = $1 ORDER BY producto, material`
    ),
    // Inventario del taller y sus movimientos (compras que se sumaron, lo fabricado y los ajustes)
    inventario: await lista(
      `SELECT material, cantidad, minimo, actualizado_en AS fecha FROM inventario_taller WHERE usuario_id = $1 ORDER BY material`
    ),
    movimientosDeInventario: await lista(
      `SELECT material, cambio, motivo, creado_en AS fecha FROM inventario_movimientos WHERE usuario_id = $1 ORDER BY movimiento_id`
    ),
    recordatoriosDeReposicion: await lista(
      `SELECT material, motivo, avisado_en AS fecha FROM recordatorios_reposicion WHERE usuario_id = $1 ORDER BY material`
    ),
    cotizacionesEnviadas: await lista(
      `SELECT p.titulo AS pedido, k.precio_unitario AS "precioUnitario", k.nota, k.estado, k.creada_en AS fecha, k.actualizada_en AS "actualizada"
       FROM cotizaciones k JOIN pedidos_cotizacion p ON p.pedido_id = k.pedido_id WHERE k.proveedor_id = $1 ORDER BY k.cotizacion_id`
    ),
    // De quienes la siguen solo se dice cuántos son, igual que en su perfil
    seguidores: Number((await pool.query("SELECT count(*)::int AS n FROM seguimientos WHERE proveedor_id = $1", [usuarioId])).rows[0].n),
    // Solo lo que hizo la persona: nunca quién la denunció o la bloqueó
    denuncias: await lista(
      `SELECT tipo, ${nombre("denunciado_id")} AS "otraPersona", motivo, detalle, estado, creada_en AS fecha
       FROM denuncias WHERE denunciante_id = $1 ORDER BY denuncia_id`
    ),
    bloqueos: await lista(`SELECT ${nombre("bloqueado_id")} AS "otraPersona", creado_en AS fecha FROM bloqueos WHERE bloqueador_id = $1 ORDER BY creado_en`),
    avisos: await lista(
      `SELECT titulo, mensaje, es_leida AS leido, fecha_creacion AS fecha FROM notificaciones WHERE usuario_id = $1 ORDER BY notificacion_id`
    ),
    // Lo que hizo la administración sobre la cuenta (lib/bitacora.ts): qué y cuándo, sin quién.
    // Las denuncias revisadas no van, porque dirían que alguien la denunció
    accionesDeAdministracion: (
      await lista(
        `SELECT accion, creada_en AS fecha FROM bitacora_admin WHERE usuario_id = $1 AND accion <> 'denuncia_revisar' ORDER BY registro_id`
      )
    ).map((r) => ({ accion: textoAccion(r.accion), fecha: r.fecha })),
  };
}
