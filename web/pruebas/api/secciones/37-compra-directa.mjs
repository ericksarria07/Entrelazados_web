// 36. Compra directa de una oferta y subasta opcional al publicar
import { B, api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('36. Compra directa');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre, deptoId: 'Managua' });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token, nombre, correo };
    };
    const prov = await crear('compra.prov@prueba.com', 'Proveedor', 'Curtiembre Compra');
    const ana = await crear('compra.ana@prueba.com', 'Emprendedor', 'Taller Ana');
    const beto = await crear('compra.beto@prueba.com', 'Emprendedor', 'Taller Beto');
    const publicar = async (titulo, extra = {}) => (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 19.99, unidad: 'por par', categoriaId: 1, ...extra } })).data;
    const subastasDe = async (id) => (await q(`SELECT count(*)::int n FROM subastas WHERE oferta_id = $1`, [id]))[0].n;
    const comprar = (u, id, body) => api('POST', `/api/ofertas/${id}/compra`, { token: u?.token, body });
    const estado = (u, id, nuevo, extra = {}) => api('PUT', `/api/tratos/${id}/estado`, { token: u.token, body: { estado: nuevo, ...extra } });
    const ver = async (u, id) => (await api('GET', `/api/ofertas?pagina=1&id=${id}`, u ? { token: u.token } : {})).data.datos[0];
    const actividad = async (u) => (await api('GET', '/api/dashboard', { token: u.token })).data.miActividad;
    const reporte = async (u) => (await api('GET', '/api/reportes', { token: u.token })).data;

    // ------------------------------------------------ subasta opcional
    const sinSubasta = await publicar('Suela sin subasta', { subasta: false });
    check('Publicar con subasta = false no abre subasta', (await subastasDe(sinSubasta.ofertaId)) === 0 && !/subasta/.test(sinSubasta.message), JSON.stringify(sinSubasta));
    const formulario = new FormData();
    for (const [k, v] of Object.entries({ titulo: 'Suela de formulario', precio: '10', unidad: 'par', categoriaId: '1', subasta: 'false' })) formulario.append(k, v);
    r = await (await fetch(B + '/api/ofertas', { method: 'POST', headers: { Authorization: 'Bearer ' + prov.token }, body: formulario })).json();
    check('…tampoco desde el formulario con fotos (llega como texto)', r.ofertaId > 0 && (await subastasDe(r.ofertaId)) === 0, JSON.stringify(r));
    const conSubasta = await publicar('Suela con subasta');
    check('Sin indicarlo, se abre como siempre', (await subastasDe(conSubasta.ofertaId)) === 1);

    // ------------------------------------------------ solicitudes que se rechazan
    const id = sinSubasta.ofertaId;
    check('Solicitar sin sesión → 401', (await comprar(null, id, { cantidad: 1 })).status === 401);
    check('Un proveedor no puede comprar → 403', (await comprar(prov, id, { cantidad: 1 })).status === 403);
    check('Una oferta que no existe → 404', (await comprar(ana, 999999, { cantidad: 1 })).status === 404);
    for (const cantidad of [0, -2, 'abc', 1.234, 100001, null]) {
        r = await comprar(ana, id, { cantidad });
        check(`Cantidad ${cantidad} → 400`, r.status === 400, JSON.stringify(r));
    }
    r = await comprar(ana, id, { cantidad: 3, precioVisto: 15 });
    check('Si el precio cambió mientras lo miraba → 409 con el precio nuevo', r.status === 409 && r.data.precio === 19.99, JSON.stringify(r));
    check('…y nada de eso creó un trato', (await q(`SELECT count(*)::int n FROM tratos_cerrados WHERE proveedor_id = $1`, [prov.id]))[0].n === 0);

    // ------------------------------------------------ solicitar
    const doble = await Promise.all([1, 2].map(() => comprar(ana, id, { cantidad: '3', precioVisto: 19.99, precio: 1, total: 1 })));
    check('Dos clics a la vez crean una sola solicitud', doble.filter((x) => x.status === 201).length === 1 && doble.filter((x) => x.status === 409).length === 1, JSON.stringify(doble));
    const { tratoId, total } = doble.find((x) => x.status === 201)?.data ?? {};
    check('El total lo calcula el servidor (3 × 19.99)', total === 59.97, String(total));
    const avisos = await q(`SELECT tipo, enlace, mensaje FROM notificaciones WHERE usuario_id = $1`, [prov.id]);
    check('El proveedor recibe el aviso en la campana', avisos.length === 1 && avisos[0].Tipo === 'SolicitudCompra' && /Taller Ana pide 3 \(por par\)/.test(avisos[0].Mensaje), JSON.stringify(avisos));
    check('…y el mensaje en el chat', /Quiero comprar «Suela sin subasta»/.test(await ctx.ultimoMensaje(ana.id, prov.id)));
    check('Quien la pidió ve que ya tiene una solicitud; los demás no', (await ver(ana, id)).SolicitudAbierta === true && (await ver(beto, id)).SolicitudAbierta === false && (await ver(null, id)).SolicitudAbierta === false);
    r = await api('GET', '/api/tratos?pagina=1&origen=Oferta', { token: prov.token });
    check('El proveedor la ve en sus tratos, con la cantidad', r.data.total === 1 && r.data.datos[0].cantidad === 3 && r.data.datos[0].unidad === 'por par' && r.data.datos[0].estado === 'Pendiente', JSON.stringify(r.data));

    // ------------------------------------------------ mientras no la aceptan
    check('Todavía no cuenta como venta', (await actividad(prov)).ventasDirectas === 0 && (await reporte(prov)).resumen.tratos === 0);
    r = await api('GET', `/api/tratos/${tratoId}/comprobante`, { token: ana.token });
    check('Sin aceptar no hay comprobante ni datos de contacto → 409', r.status === 409 && !JSON.stringify(r.data).includes(prov.correo), JSON.stringify(r));
    check('El comprador no puede aceptarla por el proveedor → 409', (await estado(ana, tratoId, 'EnProceso')).status === 409);
    check('…ni completarla para calificar → 409', (await estado(ana, tratoId, 'Completado')).status === 409);
    check('El proveedor no la completa sin aceptarla → 409', (await estado(prov, tratoId, 'Completado')).status === 409);

    // ------------------------------------------------ aceptar, completar y calificar
    r = await estado(prov, tratoId, 'EnProceso');
    check('El proveedor la acepta', r.status === 200 && /Solicitud aceptada/.test(r.data.message), JSON.stringify(r));
    check('…y el comprador recibe el aviso', /Acepté tu solicitud/.test(await ctx.ultimoMensaje(prov.id, ana.id)));
    const [mio, suyo, rep] = [await actividad(prov), await actividad(ana), await reporte(ana)];
    check('Ya cuenta en los dos dashboards, aparte de las subastas', mio.ventasDirectas === 1 && Number(mio.montoVentasDirectas) === 59.97 && mio.subastasVendidas === 0 && suyo.comprasDirectas === 1 && suyo.subastasGanadas === 0, JSON.stringify([mio, suyo]));
    check('…y en el reporte, con su tipo y sin prefijo', rep.resumen.monto === 59.97 && rep.tratos[0].origen === 'Oferta' && rep.tratos[0].lote === 'Suela sin subasta', JSON.stringify(rep.tratos));
    await api('PUT', `/api/ofertas/${id}`, { token: prov.token, body: { titulo: 'Suela cambiada', precio: 500, unidad: 'caja', categoriaId: 1 } });
    r = await api('GET', `/api/tratos/${tratoId}/comprobante`, { token: ana.token });
    check('El comprobante conserva lo acordado aunque editen la oferta', r.status === 200 && r.data.concepto === 'Suela sin subasta' && r.data.monto === 59.97 && r.data.compra.cantidad === 3 && r.data.compra.precioUnitario === 19.99 && r.data.compra.unidad === 'por par' && r.data.proveedor.correo === prov.correo, JSON.stringify(r.data));
    check('Con el trato en proceso tampoco se repite la solicitud → 409', (await comprar(ana, id, { cantidad: 1 })).status === 409);
    check('El comprador la marca completada y el proveedor lo confirma', (await estado(ana, tratoId, 'Completado')).status === 200 && (await estado(prov, tratoId, 'Completado')).data?.confirmacion === 'confirmada');
    r = await api('POST', `/api/tratos/${tratoId}/calificacion`, { token: ana.token, body: { puntuacion: 5 } });
    check('…y califica al proveedor', r.status === 201, JSON.stringify(r));
    check('Al terminar puede volver a comprar', (await ver(ana, id)).SolicitudAbierta === false && (await comprar(ana, id, { cantidad: 1 })).status === 201);

    // ------------------------------------------------ rechazar y retirar
    const deBeto = (await comprar(beto, id, { cantidad: 2 })).data.tratoId;
    r = await estado(prov, deBeto, 'Cancelado', { motivo: 'Se agotó' });
    check('El proveedor la rechaza con motivo', r.status === 200 && /rechazada/.test(r.data.message) && /No puedo aceptar.*Motivo: Se agotó/.test(await ctx.ultimoMensaje(prov.id, beto.id)), JSON.stringify(r));
    r = await api('GET', `/api/tratos/${deBeto}/comprobante`, { token: beto.token });
    check('…y el comprobante anulado no trae datos de contacto', r.status === 200 && r.data.proveedor.correo === null && r.data.proveedor.telefono === null && r.data.proveedor.ruc === null && r.data.proveedor.direccion === null, JSON.stringify(r.data));
    const otra = (await comprar(beto, id, { cantidad: 2 })).data.tratoId;
    r = await estado(beto, otra, 'Cancelado');
    check('Quien la pidió puede retirarla', r.status === 200 && /retirada/.test(r.data.message) && /Retiré mi solicitud/.test(await ctx.ultimoMensaje(beto.id, prov.id)), JSON.stringify(r));

    // ------------------------------------------------ con su subasta abierta
    const enSubasta = conSubasta.ofertaId;
    r = await comprar(ana, enSubasta, { cantidad: 1 });
    check('Con la subasta abierta y sin pujas se puede solicitar', r.status === 201, JSON.stringify(r));
    await estado(prov, r.data.tratoId, 'EnProceso');
    const [{ SubastaID: subastaId, Estado }] = await q(`SELECT subasta_id, estado FROM subastas WHERE oferta_id = $1`, [enSubasta]);
    check('…y aceptarla no cancela la subasta', Estado === 'Activa');
    await api('POST', '/api/pujas', { token: beto.token, body: { subastaId, montoPuja: 50 } });
    check('Con pujas ya no se vende directo → 409', (await comprar(beto, enSubasta, { cantidad: 1 })).status === 409 && (await ver(beto, enSubasta)).ConPujas === true);
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [subastaId]);
    check('…ni cuando venció y falta cerrarla (ya tiene ganador) → 409', (await comprar(beto, enSubasta, { cantidad: 1 })).status === 409);

    // ------------------------------------------------ proveedor suspendido y límite
    await q(`UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1`, [prov.id]);
    check('No se le compra a un proveedor suspendido → 409', (await comprar(beto, id, { cantidad: 1 })).status === 409);
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1`, [prov.id]);
    let ultimo = 0;
    for (let i = 0; i < 25 && ultimo !== 429; i++) ultimo = (await comprar(beto, 999999, { cantidad: 1 })).status;
    check('Demasiadas solicitudes en una hora → 429', ultimo === 429, String(ultimo));
}
