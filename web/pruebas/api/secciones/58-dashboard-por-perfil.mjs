// 57. Dashboard por perfil: el proveedor y el emprendedor ven solo sus datos; el admin, todo
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('57. Dashboard por perfil');
    // Las cuentas se crean directo en la base: el registro tiene un límite por IP y la suite ya
    // crea muchas cuentas antes de esta sección
    const clave = bcrypt.hashSync('Clave123', 4);
    const crear = async (correo, rol, nombre) => {
        const { insertId: id } = await q(
            `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
             VALUES ($1, $2, $3, 'Activo', true, $4, now()) RETURNING usuario_id`,
            [correo, clave, rol, VERSION_LEGAL]
        );
        await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id)
                 VALUES ($1, $2, '88880000', (SELECT departamento_id FROM departamentos WHERE nombre_departamento = 'Managua'))`, [id, nombre]);
        if (rol === 'Proveedor') await q(`INSERT INTO proveedores (usuario_id, nombre_comercial) VALUES ($1, $2)`, [id, nombre]);
        else await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)`, [id, nombre]);
        const { data } = await ctx.login(correo, 'Clave123');
        return { id, token: data.token, nombre };
    };
    const prov = await crear('dash.prov@prueba.com', 'Proveedor', 'Curtiembre Resumen');
    const prov2 = await crear('dash.prov2@prueba.com', 'Proveedor', 'Herrajes Resumen');
    const emp = await crear('dash.emp@prueba.com', 'Emprendedor', 'Taller Resumen');
    const otroEmp = await crear('dash.emp2@prueba.com', 'Emprendedor', 'Taller Ajeno');
    const dash = async (u, meses = 6) => (await api('GET', `/api/dashboard?meses=${meses}`, { token: u.token })).data;
    const publicar = async (u, titulo, categoriaId, precio, extra = {}) =>
        (await api('POST', '/api/ofertas', { token: u.token, body: { titulo, precio, unidad: 'pie²', categoriaId, ...extra } })).data;
    const trato = async (p, e, origen, origenId, monto, estado, { precioUnitario = null, dias = 0 } = {}) =>
        (await q(`INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total, precio_unitario, estado_trato, fecha_cierre)
                  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() - make_interval(days => $9)) RETURNING trato_id`,
            [p.id, e.id, origen, origenId, `Trato ${origen} ${monto}`, monto, precioUnitario, estado, dias])).insertId;

    // ------------------------------------------------ qué ve cada uno
    let d = await dash(emp);
    const PLATAFORMA = ['resumen', 'departamentos', 'actividad', 'subastas', 'pujasRecientes', 'categorias'];
    check('El emprendedor no recibe los datos de la plataforma', d.esAdmin === false && PLATAFORMA.every((k) => !(k in d)), Object.keys(d).join(','));
    check('…pero sí su actividad, su resumen y los precios del mercado', !!d.miActividad && d.miResumen?.rol === 'emprendedor' && Array.isArray(d.precios), Object.keys(d).join(','));
    check('Sin tratos, todo en 0 y la serie trae los 6 meses', d.miResumen.montoCompletado === 0 && d.miResumen.tratosCompletados === 0 && d.miResumen.ticketPromedio === 0 && d.miResumen.porMes.length === 6, JSON.stringify(d.miResumen));
    d = await dash(prov);
    check('El proveedor tampoco recibe los datos de la plataforma', PLATAFORMA.every((k) => !(k in d)) && d.miResumen?.rol === 'proveedor', Object.keys(d).join(','));
    d = (await api('GET', '/api/dashboard', { token: ctx.admin.token })).data;
    check('El administrador sí ve toda la plataforma', d.esAdmin === true && PLATAFORMA.every((k) => k in d) && !('miResumen' in d), Object.keys(d).join(','));
    check('Sin sesión → 401', (await api('GET', '/api/dashboard')).status === 401);

    // ------------------------------------------------ montos separados
    const cuero = await publicar(prov, 'Cuero resumen', 1, 10, { subasta: false });
    const hebilla = await publicar(prov2, 'Hebilla resumen', 6, 4, { subasta: false });
    const conSubasta = await publicar(prov, 'Hilo resumen', 9, 5);
    const [{ SubastaID: subastaId }] = await q(`SELECT subasta_id FROM subastas WHERE oferta_id = $1`, [conSubasta.ofertaId]);
    const pedido = (await api('POST', '/api/pedidos', { token: emp.token, body: { titulo: 'Pegamento resumen', categoriaId: 12, cantidad: 2, unidad: 'galón', dias: 7 } })).data.pedidoId;

    await trato(prov, emp, 'Oferta', cuero.ofertaId, 100, 'Completado', { precioUnitario: 10 });
    await trato(prov, emp, 'Oferta', cuero.ofertaId, 50, 'EnProceso', { precioUnitario: 12 });
    await trato(prov, emp, 'Oferta', cuero.ofertaId, 999, 'Pendiente'); // solicitud sin aceptar: no cuenta
    await trato(prov, emp, 'Oferta', cuero.ofertaId, 70, 'Cancelado');
    await trato(prov2, emp, 'Oferta', hebilla.ofertaId, 40, 'Completado', { precioUnitario: 4 });
    await trato(prov, emp, 'Subasta', subastaId, 30, 'Pendiente'); // subasta ganada, aún sin acordar: en proceso
    await trato(prov2, emp, 'Cotizacion', pedido, 60, 'Completado', { precioUnitario: 30 });
    await trato(prov, emp, 'Oferta', cuero.ofertaId, 500, 'Completado', { dias: 400 }); // fuera del periodo
    await trato(prov, otroEmp, 'Oferta', cuero.ofertaId, 20, 'Completado', { precioUnitario: 10 });

    let r = (await dash(emp)).miResumen;
    check('Gastado: solo los completados del periodo (100 + 40 + 60)', r.montoCompletado === 200, JSON.stringify(r));
    check('En proceso: el trato en proceso y la subasta ganada (50 + 30), no la solicitud sin aceptar', r.montoEnProceso === 80, JSON.stringify(r));
    check('Conteos: 3 completados, 2 en proceso, 1 cancelado', r.tratosCompletados === 3 && r.tratosEnProceso === 2 && r.tratosCancelados === 1, JSON.stringify(r));
    check('Gasto promedio por compra: 200 / 3', r.ticketPromedio === 66.67, String(r.ticketPromedio));
    check('El mes actual suma 200 completado y 80 en proceso', r.porMes.at(-1).completado === 200 && r.porMes.at(-1).enProceso === 80, JSON.stringify(r.porMes));
    const cat = (id) => r.categorias.find((c) => c.categoriaId === id);
    check('Categoría de una compra directa (sale de la oferta)', cat(1)?.monto === 150 && cat(1)?.tratos === 2, JSON.stringify(r.categorias));
    check('…de una subasta (sale de la subasta)', cat(9)?.monto === 30, JSON.stringify(r.categorias));
    check('…y de una cotización (sale del pedido)', cat(12)?.monto === 60, JSON.stringify(r.categorias));
    check('Lo que más compra va primero (por monto)', r.categorias[0].categoriaId === 1, JSON.stringify(r.categorias));
    check('Precio por unidad que pagó en cada categoría', cat(1)?.precioUnitario === 11 && cat(6)?.precioUnitario === 4, JSON.stringify(r.categorias));
    check('Sus proveedores: primero a quien más le compra', r.contrapartes.length === 2 && r.contrapartes[0].id === prov.id && r.contrapartes[0].monto === 180, JSON.stringify(r.contrapartes));
    check('El emprendedor no tiene lista de publicaciones', r.publicaciones.length === 0);
    r = (await dash(emp, 12)).miResumen;
    check('Con 12 meses tampoco entra el trato de hace 400 días', r.montoCompletado === 200, String(r.montoCompletado));

    // ------------------------------------------------ el proveedor
    r = (await dash(prov)).miResumen;
    check('Vendido: sus completados (100 + 20), nada de otro proveedor', r.montoCompletado === 120, JSON.stringify(r));
    check('Por cobrar: 50 + 30', r.montoEnProceso === 80, JSON.stringify(r));
    check('Sus clientes: los dos emprendedores, primero el que más compra', r.contrapartes.length === 2 && r.contrapartes[0].id === emp.id && r.contrapartes[1].id === otroEmp.id, JSON.stringify(r.contrapartes));
    check('Su publicación más vendida', r.publicaciones.length === 1 && r.publicaciones[0].ofertaId === cuero.ofertaId && r.publicaciones[0].tratos === 3 && r.publicaciones[0].monto === 170 && r.publicaciones[0].existe === true, JSON.stringify(r.publicaciones));
    r = (await dash(prov2)).miResumen;
    check('El otro proveedor ve solo lo suyo (40 + 60)', r.montoCompletado === 100 && r.contrapartes.length === 1, JSON.stringify(r));

    // ------------------------------------------------ precios del mercado
    const precioDe = async (u, id) => (await dash(u)).precios.find((p) => p.categoriaId === id);
    const antes = await precioDe(emp, 6);
    await publicar(prov2, 'Hebilla cara resumen', 6, 9, { subasta: false });
    const agotada = await publicar(prov2, 'Hebilla agotada resumen', 6, 1, { subasta: false });
    await q(`UPDATE ofertas SET agotada = true WHERE oferta_id = $1`, [agotada.ofertaId]);
    const despues = await precioDe(emp, 6);
    check('Precios: cuenta las publicaciones disponibles y no las agotadas', despues.ofertas === antes.ofertas + 1 && despues.precioMinimo <= 4 && despues.precioMaximo >= 9, JSON.stringify([antes, despues]));
    check('Trae las 15 categorías, también las que no tienen publicaciones', (await dash(emp)).precios.length === (await q(`SELECT count(*)::int n FROM categorias_materiales`))[0].n, '');
}
