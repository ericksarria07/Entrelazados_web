// ==========================================================================
// DATOS INVENTADOS PARA LAS VISTAS PREVIAS
//
// Personas, talleres y publicaciones que no existen. Los correos terminan en .test (un dominio
// reservado: nunca llega nada a nadie) y los teléfonos empiezan con 0000.
// Todas las cuentas usan la misma contraseña. Está a la vista a propósito: solo sirve en una vista
// previa, que está protegida por Vercel y no tiene datos reales.
// npm run test:api carga estos datos una vez, para que el CI avise si un cambio del esquema los rompe.
// ==========================================================================
import bcrypt from "bcryptjs";
import { VERSION_LEGAL } from "../lib/legal.ts";

export const CLAVE = "VistaPrevia1!";

const PERSONAS = [
  { clave: "admin", correo: "admin@ejemplo.test", rol: "Administrador", nombre: "Admin Inventado", depto: "Managua" },
  { clave: "cuero", correo: "proveedor@ejemplo.test", rol: "Proveedor", nombre: "Curtiembre Inventada", depto: "León", material: "Cuero" },
  { clave: "suelas", correo: "proveedor2@ejemplo.test", rol: "Proveedor", nombre: "Suelas de Ejemplo", depto: "Masaya", material: "Suelas" },
  { clave: "taller", correo: "taller@ejemplo.test", rol: "Emprendedor", nombre: "Taller Inventado", depto: "Managua" },
  { clave: "taller2", correo: "taller2@ejemplo.test", rol: "Emprendedor", nombre: "Calzado de Ejemplo", depto: "Managua" },
  { clave: "taller3", correo: "taller3@ejemplo.test", rol: "Emprendedor", nombre: "Botas Imaginarias", depto: "Granada" },
];

const OFERTAS = [
  { clave: "vacuno", de: "cuero", titulo: "Cuero vacuno natural", categoria: "Cuero Bovino / Vacuno", precio: 85, unidad: "Pie cuadrado", cantidad: 600, escalones: [{ desde: 100, precio: 76 }, { desde: 300, precio: 70 }] },
  { clave: "gamuza", de: "cuero", titulo: "Gamuza café", categoria: "Gamuza y Carnaza", precio: 60, unidad: "Pie cuadrado", cantidad: 120 },
  { clave: "charol", de: "cuero", titulo: "Charol negro", categoria: "Cuero Charol y Acabados Especiales", precio: 110, unidad: "Pie cuadrado", cantidad: 80 },
  { clave: "suela", de: "suelas", titulo: "Suelas de hule talla 38 a 42", categoria: "Suelas, Tacones y Tapas (Calzado)", precio: 95, unidad: "Par", cantidad: 200, escalones: [{ desde: 50, precio: 88 }] },
  { clave: "hilo", de: "suelas", titulo: "Hilo encerado blanco", categoria: "Hilos Encerados y Trenzados", precio: 45, unidad: "Rollo", cantidad: null },
  { clave: "hebillas", de: "suelas", titulo: "Hebillas doradas", categoria: "Herrajes, Hebillas y Mosquetones", precio: 12, unidad: "Unidad", cantidad: 0 },
];

// c: una conexión de pg con las migraciones aplicadas y sin datos
export async function sembrarVistaPrevia(c) {
  const una = async (sql, valores) => Object.values((await c.query(sql, valores)).rows[0])[0];
  const hash = bcrypt.hashSync(CLAVE, 10);

  const deptos = {};
  for (const nombre of new Set(PERSONAS.map((p) => p.depto))) {
    deptos[nombre] = await una("INSERT INTO departamentos (nombre_departamento) VALUES ($1) RETURNING departamento_id", [nombre]);
  }

  const u = {};
  for (const [i, p] of PERSONAS.entries()) {
    const id = await una(
      `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, terminos_version, terminos_aceptados_en)
       VALUES ($1, $2, $3, $4, now()) RETURNING usuario_id`,
      [p.correo, hash, p.rol, VERSION_LEGAL]
    );
    u[p.clave] = id;
    await c.query("INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id) VALUES ($1, $2, $3, $4)", [
      id, p.nombre, `0000000${i + 1}`, deptos[p.depto],
    ]);
    if (p.rol === "Administrador") await c.query("INSERT INTO administradores (usuario_id) VALUES ($1)", [id]);
    if (p.rol === "Emprendedor") await c.query("INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)", [id, p.nombre]);
    if (p.rol === "Proveedor") {
      await c.query(
        `INSERT INTO proveedores (usuario_id, nombre_comercial, descripcion_empresa, tipo_materia_prima_principal)
         VALUES ($1, $2, 'Proveedor inventado para las vistas previas.', $3)`,
        [id, p.nombre, p.material]
      );
    }
  }

  const o = {};
  for (const x of OFERTAS) {
    o[x.clave] = await una(
      `INSERT INTO ofertas (proveedor_id, titulo_material, descripcion, categoria_id, precio, unidad_medida, distancia_simulada_km, cantidad_disponible, escalones_precio)
       VALUES ($1, $2, 'Publicación inventada para probar la página.',
               (SELECT categoria_id FROM categorias_materiales WHERE nombre_categoria = $3), $4, $5, 0, $6, $7) RETURNING oferta_id`,
      [u[x.de], x.titulo, x.categoria, x.precio, x.unidad, x.cantidad, JSON.stringify(x.escalones ?? [])]
    );
  }

  // Dos subastas: una con pujas y otra sin
  const subasta = (oferta, titulo, base, actual, dias) =>
    una(
      `INSERT INTO subastas (proveedor_id, oferta_id, categoria_id, titulo_lote, precio_base, precio_actual, fecha_fin)
       SELECT proveedor_id, oferta_id, categoria_id, $2, $3, $4, now() + make_interval(days => $5) FROM ofertas WHERE oferta_id = $1 RETURNING subasta_id`,
      [oferta, titulo, base, actual, dias]
    );
  const conPujas = await subasta(o.gamuza, "Lote de gamuza café", 1000, 1300, 5);
  await subasta(o.charol, "Lote de charol negro", 1500, 1500, 7);
  await c.query(
    `INSERT INTO pujas (subasta_id, emprendedor_id, monto_puja, fecha_puja)
     VALUES ($1, $2, 1100, now() - interval '2 hours'), ($1, $3, 1300, now() - interval '1 hour')`,
    [conPujas, u.taller, u.taller2]
  );

  // Una compra en grupo abierta, un pedido de cotización con respuesta y dos tratos
  const grupo = await una(
    `INSERT INTO compras_grupo (oferta_id, creador_id, cantidad_meta, precio_meta, vence_en)
     VALUES ($1, $2, 100, 76, now() + interval '5 days') RETURNING grupo_id`,
    [o.vacuno, u.taller2]
  );
  await c.query("INSERT INTO compras_grupo_participantes (grupo_id, usuario_id, cantidad) VALUES ($1, $2, 40)", [grupo, u.taller2]);

  const pedido = await una(
    `INSERT INTO pedidos_cotizacion (emprendedor_id, titulo, descripcion, categoria_id, cantidad, unidad, fecha_limite)
     VALUES ($1, 'Forro sintético beige', 'Pedido inventado.',
             (SELECT categoria_id FROM categorias_materiales WHERE nombre_categoria = 'Forros Textiles y Sintéticos'), 30, 'Metro', now() + interval '10 days')
     RETURNING pedido_id`,
    [u.taller]
  );
  await c.query("INSERT INTO cotizaciones (pedido_id, proveedor_id, precio_unitario, nota) VALUES ($1, $2, 140, 'Entrega en 3 días.')", [pedido, u.suelas]);

  const trato = (oferta, comprador, cantidad, estado, dias) =>
    una(
      `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total, cantidad, unidad_medida,
                                    precio_unitario, precio_lista, estado_trato, fecha_cierre)
       SELECT proveedor_id, $2, 'Oferta', oferta_id, titulo_material, precio * $3::numeric, $3::numeric, unidad_medida, precio, precio, $4,
              now() - make_interval(days => $5)
         FROM ofertas WHERE oferta_id = $1 RETURNING trato_id`,
      [oferta, comprador, cantidad, estado, dias]
    );
  const completado = await trato(o.suela, u.taller, 20, "Completado", 12);
  await trato(o.vacuno, u.taller, 15, "Pendiente", 0);
  await c.query(
    `INSERT INTO calificaciones (trato_id, autor_id, calificado_id, puntuacion, comentario)
     VALUES ($1, $2, $3, 5, 'Buen material y a tiempo.'), ($1, $3, $2, 4, 'Todo bien con el pago.')`,
    [completado, u.taller, u.suelas]
  );

  await c.query(
    `INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto, fecha_envio)
     VALUES ($1, $2, 'Hola, ¿el cuero viene en café?', now() - interval '3 hours'), ($2, $1, 'Sí, en café y en negro.', now() - interval '2 hours')`,
    [u.taller, u.cuero]
  );
  await c.query("INSERT INTO favoritos (usuario_id, oferta_id) VALUES ($1, $2)", [u.taller, o.suela]);
  await c.query("INSERT INTO seguimientos (seguidor_id, proveedor_id) VALUES ($1, $2)", [u.taller, u.cuero]);
  return PERSONAS.map((p) => p.correo);
}
