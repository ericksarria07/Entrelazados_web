// 40. Cantidad disponible y publicaciones agotadas
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('40. Cantidad disponible y agotadas');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('stock.prov@prueba.com', 'Proveedor', 'Curtiembre Stock');
    const otroProv = await crear('stock.otro@prueba.com', 'Proveedor', 'Curtiembre Ajena');
    const ana = await crear('stock.ana@prueba.com', 'Emprendedor', 'Taller Stock Ana');
    const beto = await crear('stock.beto@prueba.com', 'Emprendedor', 'Taller Stock Beto');
    const carla = await crear('stock.carla@prueba.com', 'Emprendedor', 'Taller Stock Carla');
    const publicar = (body) => api('POST', '/api/ofertas', { token: prov.token, body: { titulo: 'Suela con stock', precio: 10, unidad: 'par', categoriaId: 1, subasta: false, ...body } });
    const ver = async (id) => (await api('GET', `/api/ofertas?pagina=1&id=${id}`, { token: ana.token })).data.datos[0];
    const comprar = (u, id, cantidad) => api('POST', `/api/ofertas/${id}/compra`, { token: u.token, body: { cantidad } });
    const estado = (u, id, nuevo) => api('PUT', `/api/tratos/${id}/estado`, { token: u.token, body: { estado: nuevo } });
    const agotar = (u, id, agotada) => api('PUT', `/api/ofertas/${id}/agotada`, { token: u?.token, body: { agotada } });

    check('Cantidad no válida al publicar → 400', (await publicar({ cantidadDisponible: 'muchas' })).status === 400);
    const { ofertaId } = (await publicar({ cantidadDisponible: '10' })).data;
    r = await ver(ofertaId);
    check('Publicar con cantidad la muestra y no está agotada', r.CantidadDisponible === 10 && r.Agotada === false, JSON.stringify(r));
    const { ofertaId: sinCantidad } = (await publicar({ titulo: 'Suela sin cantidad' })).data;
    r = await ver(sinCantidad);
    check('Sin cantidad queda null y se puede pedir lo que sea', r.CantidadDisponible === null && r.Agotada === false && (await comprar(ana, sinCantidad, 5000)).status === 201);

    r = await comprar(ana, ofertaId, 12);
    check('Pedir más de lo que queda → 409 con lo disponible', r.status === 409 && r.data.disponible === 10 && /Solo quedan 10/.test(r.data.message), JSON.stringify(r));
    const t1 = (await comprar(ana, ofertaId, 6)).data.tratoId;
    const t2 = (await comprar(beto, ofertaId, 6)).data.tratoId;
    check('Las solicitudes pendientes no apartan cantidad', !!t1 && !!t2 && (await ver(ofertaId)).CantidadDisponible === 10);
    r = await estado(prov, t1, 'EnProceso');
    check('Aceptar una solicitud descuenta su cantidad', r.status === 200 && (await ver(ofertaId)).CantidadDisponible === 4, JSON.stringify(r));
    r = await estado(prov, t2, 'EnProceso');
    check('Aceptar otra que no alcanza → 409 y no cambia nada', r.status === 409 && /Solo te quedan 4/.test(r.data.message) && (await ver(ofertaId)).CantidadDisponible === 4, JSON.stringify(r));
    await estado(prov, t2, 'Cancelado');
    check('Rechazar una solicitud sin aceptar no devuelve nada', (await ver(ofertaId)).CantidadDisponible === 4);
    r = await estado(ana, t1, 'Cancelado');
    check('Cancelar un trato ya aceptado devuelve la cantidad', r.status === 200 && (await ver(ofertaId)).CantidadDisponible === 10, JSON.stringify(r));
    const t3 = (await comprar(beto, ofertaId, 10)).data.tratoId;
    await estado(prov, t3, 'EnProceso');
    await estado(beto, t3, 'Completado');
    r = await ver(ofertaId);
    check('Al llegar a 0 se ve agotada, y completar el trato no la cambia', r.CantidadDisponible === 0 && r.Agotada === true, JSON.stringify(r));
    r = await comprar(carla, ofertaId, 1);
    check('Pedir una agotada → 409', r.status === 409 && r.data.agotada === true, JSON.stringify(r));

    const editar = (body) => api('PUT', `/api/ofertas/${ofertaId}`, { token: prov.token, body: { titulo: 'Suela con stock', precio: 10, unidad: 'par', categoriaId: 1, ...body } });
    await editar({ cantidadDisponible: '5' });
    check('Editar la cantidad la vuelve a poner a la venta', (await ver(ofertaId)).Agotada === false && (await ver(ofertaId)).CantidadDisponible === 5);
    await editar({ precio: 11 });
    check('Editar sin el campo no toca la cantidad', (await ver(ofertaId)).CantidadDisponible === 5);
    check('Cantidad no válida al editar → 400', (await editar({ cantidadDisponible: '-3' })).status === 400);

    // ------------------------------------------------ marcar como agotada
    check('Marcar sin sesión → 401', (await agotar(null, ofertaId, true)).status === 401);
    check('Una emprendedora no puede → 403', (await agotar(ana, ofertaId, true)).status === 403);
    check('Otro proveedor → 404', (await agotar(otroProv, ofertaId, true)).status === 404);
    check('Sin decir true o false → 400', (await agotar(prov, ofertaId, 'si')).status === 400);
    r = await agotar(prov, ofertaId, true);
    check('Marcarla como agotada → 200 y ya no recibe solicitudes', r.status === 200 && (await ver(ofertaId)).Agotada === true && (await comprar(carla, ofertaId, 1)).status === 409, JSON.stringify(r));
    r = await agotar(prov, ofertaId, false);
    check('Volver a venderla → 200 y recibe solicitudes otra vez', r.status === 200 && (await ver(ofertaId)).Agotada === false && (await comprar(carla, ofertaId, 1)).status === 201, JSON.stringify(r));
}
