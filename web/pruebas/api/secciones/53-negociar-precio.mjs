// 52. Negociar el precio de una compra directa (lib/negociacion.ts): el comprador propone al pedir,
// responde quien no hizo la última propuesta, hasta 3 propuestas; aceptar deja el trato en proceso.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('52. Negociar el precio');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('negocia.prov@prueba.com', 'Proveedor', 'Curtiembre Negociadora');
    const comp = await crear('negocia.comp@prueba.com', 'Emprendedor', 'Taller Negociador');
    const otro = await crear('negocia.otro@prueba.com', 'Emprendedor', 'Taller Ajeno');
    const [{ CategoriaID: categoriaId }] = await q(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    r = await api('POST', '/api/ofertas', { token: prov.token, body: { titulo: 'Cuero negociable', unidad: 'por pie²', precio: 100, categoriaId, subasta: false, cantidadDisponible: '50' } });
    const ofertaId = r.data.ofertaId;
    // Solo se permite una solicitud abierta por publicación: las anteriores se dan por terminadas
    const comprar = async (body) => {
        await q(`UPDATE tratos_cerrados SET estado_trato = 'Completado' WHERE origen_id = $1 AND tipo_origen = 'Oferta' AND estado_trato IN ('Pendiente', 'EnProceso')`, [ofertaId]);
        return api('POST', `/api/ofertas/${ofertaId}/compra`, { token: comp.token, body: { cantidad: 10, ...body } });
    };
    const disponible = async () => Number((await q(`SELECT cantidad_disponible AS "disp" FROM ofertas WHERE oferta_id = $1`, [ofertaId]))[0].disp);
    const responder = (u, id, accion, precio) => api('PUT', `/api/tratos/${id}/propuesta`, { token: u.token, body: { accion, precio } });
    const fila = async (id) => (await q(`SELECT estado_trato AS "estadoTrato", precio_unitario AS "precioUnitario", monto_total AS "montoTotal", precio_propuesto AS "precioPropuesto",
              propuesto_por AS "propuestoPor", rondas, precio_lista AS "precioLista" FROM tratos_cerrados WHERE trato_id = $1`, [id]))[0];
    const enLista = async (u, id) => (await api('GET', '/api/tratos', { token: u.token })).data.find((t) => t.id === id);

    // ---------- Proponer al pedir
    r = await comprar({ precioPropuesto: 100 });
    check('Proponer el mismo precio de la publicación → 400', r.status === 400 && r.data.campo === 'precioPropuesto', JSON.stringify(r.data));
    r = await comprar({ precioPropuesto: 80 });
    const t1 = r.data.tratoId;
    let f = await fila(t1);
    check('Pedir con propuesta de C$80: ronda 1, precio de lista guardado', r.status === 201 && Number(f.precioPropuesto) === 80 && f.propuestoPor === comp.id && f.rondas === 1 && Number(f.precioLista) === 100 && Number(f.montoTotal) === 1000, JSON.stringify(f));
    let t = await enLista(prov, t1);
    check('El proveedor ve la propuesta (no es suya)', t?.propuesta?.precio === 80 && t.propuesta.deMi === false && t.propuesta.rondas === 1, JSON.stringify(t?.propuesta));
    check('El comprador la ve como suya', (await enLista(comp, t1))?.propuesta?.deMi === true);

    // ---------- Permisos y turnos
    check('Quien propuso no la responde → 409', (await responder(comp, t1, 'aceptar')).status === 409);
    check('Un tercero → 404', (await responder(otro, t1, 'aceptar')).status === 404);
    check('Acción no válida → 400', (await responder(prov, t1, 'regatear')).status === 400);
    r = await api('PUT', `/api/tratos/${t1}/estado`, { token: prov.token, body: { estado: 'EnProceso' } });
    check('Aceptar la solicitud a ciegas con una propuesta pendiente → 409', r.status === 409, JSON.stringify(r.data));
    check('Contraofertar por encima del precio de lista → 400', (await responder(prov, t1, 'contraofertar', 120)).status === 400);

    // ---------- 3 rondas
    r = await responder(prov, t1, 'contraofertar', 95);
    f = await fila(t1);
    check('Ronda 2: el proveedor propone C$95', r.status === 200 && Number(f.precioPropuesto) === 95 && f.propuestoPor === prov.id && f.rondas === 2 && f.estadoTrato === 'Pendiente', JSON.stringify(r.data));
    const aviso = (await q(`SELECT titulo FROM notificaciones WHERE usuario_id = $1 AND tipo = 'PropuestaPrecio' AND referencia_id = $2`, [comp.id, t1]))[0];
    check('…y el comprador recibe el aviso', /Te proponen C\$95\.00 c\/u/.test(aviso?.Titulo), JSON.stringify(aviso));
    r = await responder(comp, t1, 'contraofertar', 88);
    check('Ronda 3: el comprador propone C$88', r.status === 200 && (await fila(t1)).rondas === 3);
    r = await responder(prov, t1, 'contraofertar', 92);
    check('Una cuarta propuesta → 409', r.status === 409, JSON.stringify(r.data));

    // ---------- Aceptar: en proceso, precio y total acordados, y baja la cantidad disponible
    r = await responder(prov, t1, 'aceptar');
    f = await fila(t1);
    const quedan = await disponible();
    check('El proveedor acepta C$88: en proceso, C$880 en total', r.status === 200 && f.estadoTrato === 'EnProceso' && Number(f.precioUnitario) === 88 && Number(f.montoTotal) === 880 && f.precioPropuesto === null, JSON.stringify(f));
    check('…la cantidad disponible baja de 50 a 40', Number(quedan) === 40, String(quedan));
    r = await api('GET', `/api/tratos/${t1}/comprobante`, { token: comp.token });
    check('El comprobante dice el precio de lista', r.status === 200 && r.data.compra?.precioUnitario === 88 && r.data.compra?.precioLista === 100, JSON.stringify(r.data?.compra));
    check('Aceptar otra vez → 409', (await responder(prov, t1, 'aceptar')).status === 409);

    // ---------- Rechazar: queda el precio de lista y la solicitud se acepta como siempre
    r = await comprar({ precioPropuesto: 70 });
    const t2 = r.data.tratoId;
    r = await responder(prov, t2, 'rechazar');
    f = await fila(t2);
    check('Rechazar el precio: sin propuesta y sigue pendiente', r.status === 200 && f.precioPropuesto === null && f.estadoTrato === 'Pendiente', JSON.stringify(f));
    r = await api('PUT', `/api/tratos/${t2}/estado`, { token: prov.token, body: { estado: 'EnProceso' } });
    check('…y el proveedor acepta la solicitud al precio de lista (C$1000)', r.status === 200 && Number((await fila(t2)).montoTotal) === 1000);

    // ---------- El comprador acepta la contraoferta del proveedor
    r = await comprar({ precioPropuesto: 60 });
    const t3 = r.data.tratoId;
    await responder(prov, t3, 'contraofertar', 90);
    r = await responder(comp, t3, 'aceptar');
    f = await fila(t3);
    check('El comprador acepta la contraoferta: en proceso a C$90', r.status === 200 && f.estadoTrato === 'EnProceso' && Number(f.precioUnitario) === 90, JSON.stringify(r.data));

    // ---------- Dos aceptaciones a la vez: solo una pasa y la cantidad baja una vez
    r = await comprar({ precioPropuesto: 85 });
    await q(`UPDATE ofertas SET cantidad_disponible = 100 WHERE oferta_id = $1`, [ofertaId]);
    const t4 = r.data.tratoId;
    const [a, b] = await Promise.all([responder(prov, t4, 'aceptar'), responder(prov, t4, 'aceptar')]);
    const despues = await disponible();
    check('Dos «aceptar» a la vez: uno 200 y otro 409, y la cantidad baja una sola vez', [a.status, b.status].sort().join() === '200,409' && Number(despues) === 90, `${a.status} ${b.status} ${despues}`);

    // ---------- Sin propuesta no hay nada que responder
    r = await comprar({});
    check('Responder sin propuesta → 409', (await responder(prov, r.data.tratoId, 'aceptar')).status === 409);
}
