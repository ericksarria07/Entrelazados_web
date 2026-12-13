// 54. Elegir una cotización (lib/cotizaciones.ts, elegirCotizacion): solo quien pidió, abierto o ya
// vencido; crea el trato en proceso con la cantidad y el precio cotizados y avisa a todos.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('54. Elegir una cotización');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const emp = await crear('elige.emp@prueba.com', 'Emprendedor', 'Taller Que Elige');
    const otroEmp = await crear('elige.otro@prueba.com', 'Emprendedor', 'Taller Curioso');
    const p1 = await crear('elige.p1@prueba.com', 'Proveedor', 'Curtiembre Elegida');
    const p2 = await crear('elige.p2@prueba.com', 'Proveedor', 'Curtiembre No Elegida');
    const p3 = await crear('elige.p3@prueba.com', 'Proveedor', 'Curtiembre Que Bloquea');
    const [{ id: cat }] = await q(`SELECT min(categoria_id) AS "id" FROM categorias_materiales`);
    const pedir = async (titulo, extra = {}) =>
        (await api('POST', '/api/pedidos', { token: emp.token, body: { titulo, categoriaId: cat, cantidad: 20, unidad: 'pie²', dias: 7, ...extra } })).data.pedidoId;
    const cotizar = (u, id, precio) => api('PUT', `/api/pedidos/${id}/cotizacion`, { token: u.token, body: { precio } });
    const idCot = async (pedido, u) => (await q(`SELECT cotizacion_id AS "k" FROM cotizaciones WHERE pedido_id = $1 AND proveedor_id = $2`, [pedido, u.id]))[0].k;
    const elegir = (u, pedido, cotizacionId) => api('POST', `/api/pedidos/${pedido}/elegir`, { token: u.token, body: { cotizacionId } });
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const antes = (await api('GET', '/api/dashboard', { token: emp.token })).data.miActividad;

    // ---------- Un pedido con dos cotizaciones
    const pedido = await pedir('Cuero graso café');
    await cotizar(p1, pedido, 70);
    await cotizar(p2, pedido, 65);
    const [k1, k2] = [await idCot(pedido, p1), await idCot(pedido, p2)];

    check('Otro emprendedor no elige → 404', (await elegir(otroEmp, pedido, k1)).status === 404);
    check('Sin cotizacionId → 400', (await elegir(emp, pedido, null)).status === 400);
    const otroPedido = await pedir('Otro material');
    check('Una cotización de otro pedido → 404', (await elegir(emp, otroPedido, k1)).status === 404);

    // ---------- El proveedor cambia su precio después de que se mostró (precioVisto)
    // Con otra cuenta (otroEmp): así no cambia el chat ni el dashboard que se revisan más abajo
    const cambiado = (await api('POST', '/api/pedidos', { token: otroEmp.token, body: { titulo: 'Cuero con precio cambiado', categoriaId: cat, cantidad: 20, unidad: 'pie²', dias: 7 } })).data.pedidoId;
    await cotizar(p1, cambiado, 50);
    const kc = await idCot(cambiado, p1);
    await cotizar(p1, cambiado, 58); // el emprendedor todavía ve 50
    r = await api('POST', `/api/pedidos/${cambiado}/elegir`, { token: otroEmp.token, body: { cotizacionId: kc, precioVisto: 50 } });
    const sinTrato = await q(`SELECT 1 FROM tratos_cerrados WHERE tipo_origen = 'Cotizacion' AND origen_id = $1`, [cambiado]);
    const [{ e4 }] = await q(`SELECT estado AS "e4" FROM pedidos_cotizacion WHERE pedido_id = $1`, [cambiado]);
    check('Con un precio que ya cambió → 409 con el precio nuevo, y no elige', r.status === 409 && r.data.precio === 58 && /58/.test(r.data.message) && !sinTrato.length && e4 === 'Abierto', JSON.stringify(r.data));
    r = await api('POST', `/api/pedidos/${cambiado}/elegir`, { token: otroEmp.token, body: { cotizacionId: kc, precioVisto: '58.00' } });
    const [tc] = await q(`SELECT precio_unitario AS "pu" FROM tratos_cerrados WHERE trato_id = $1`, [r.data?.tratoId ?? 0]);
    check('…con el precio nuevo sí elige, al precio que vio', r.status === 201 && Number(tc?.pu) === 58, JSON.stringify(r.data));

    // ---------- Dos elecciones a la vez: solo una pasa
    const [a, b] = await Promise.all([elegir(emp, pedido, k1), elegir(emp, pedido, k2)]);
    const gano = a.status === 201 ? a : b;
    check('Dos elecciones a la vez: una 201 y otra 409', [a.status, b.status].sort().join() === '201,409', `${a.status} ${b.status}`);
    const elegida = gano === a ? k1 : k2;
    const [elegido, noElegido] = elegida === k1 ? [p1, p2] : [p2, p1];
    const precio = elegida === k1 ? 70 : 65;
    const tratoId = gano.data.tratoId;
    const [t] = await q(
        `SELECT tipo_origen AS "o", origen_id AS "oid", estado_trato AS "e", proveedor_id AS "pid", cantidad AS "c", unidad_medida AS "u",
                precio_unitario AS "pu", monto_total AS "mt", descripcion_resumen AS "d" FROM tratos_cerrados WHERE trato_id = $1`,
        [tratoId]
    );
    check('Crea el trato en proceso con la cantidad y el precio cotizados',
        t.o === 'Cotizacion' && t.oid === pedido && t.e === 'EnProceso' && t.pid === elegido.id && Number(t.c) === 20 && t.u === 'pie²' && Number(t.pu) === precio && Number(t.mt) === precio * 20 && t.d === 'Cotización: Cuero graso café',
        JSON.stringify(t));
    const estados = await q(`SELECT proveedor_id AS "p", estado AS "e2" FROM cotizaciones WHERE pedido_id = $1 ORDER BY proveedor_id`, [pedido]);
    check('Una queda Elegida y la otra NoElegida', estados.find((x) => x.p === elegido.id)?.e2 === 'Elegida' && estados.find((x) => x.p === noElegido.id)?.e2 === 'NoElegida', JSON.stringify(estados));
    const [{ e3 }] = await q(`SELECT estado AS "e3" FROM pedidos_cotizacion WHERE pedido_id = $1`, [pedido]);
    check('El pedido queda Elegido', e3 === 'Elegido');
    const chat = await q(`SELECT 1 FROM mensajes_chat WHERE remitente_id = $1 AND destinatario_id = $2 AND contenido_texto LIKE '%Elegí tu cotización%'`, [emp.id, elegido.id]);
    check('Deja un mensaje en el chat con el elegido', chat.length === 1);
    await esperar(1000);
    const avisoSi = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'CotizacionElegida' AND referencia_id = $2`, [elegido.id, tratoId]);
    const avisoNo = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'CotizacionNoElegida' AND referencia_id = $2`, [noElegido.id, pedido]);
    check('Avisa al elegido y al no elegido', avisoSi.length === 1 && avisoNo.length === 1);
    check('Elegir otra vez → 409', (await elegir(emp, pedido, elegida === k1 ? k2 : k1)).status === 409);

    // ---------- El resto del sitio lo reconoce
    r = await api('GET', '/api/pedidos', { token: emp.token });
    check('Mis pedidos muestra el trato creado', r.data.find((p) => p.id === pedido)?.tratoId === tratoId);
    r = await api('GET', '/api/tratos?origen=Cotizacion', { token: elegido.token });
    check('Mis ventas del proveedor filtradas por Cotizacion', r.status === 200 && r.data.some((x) => x.id === tratoId && x.origen === 'Cotizacion') && r.data.every((x) => x.origen === 'Cotizacion'), JSON.stringify(r.data));
    r = await api('GET', `/api/tratos/${tratoId}/comprobante`, { token: emp.token });
    check('El comprobante trae cantidad y precio', r.status === 200 && r.data.origen === 'Cotizacion' && r.data.compra?.cantidad === 20 && r.data.compra?.precioUnitario === precio && r.data.concepto === 'Cuero graso café', JSON.stringify(r.data?.compra));
    const despues = (await api('GET', '/api/dashboard', { token: emp.token })).data.miActividad;
    check('El dashboard la suma a las compras', despues.comprasDirectas === antes.comprasDirectas + 1 && despues.montoComprasDirectas === antes.montoComprasDirectas + precio * 20, `${JSON.stringify(antes)} → ${JSON.stringify(despues)}`);
    r = await api('PUT', `/api/tratos/${tratoId}/estado`, { token: elegido.token, body: { estado: 'Completado' } });
    check('El trato se completa como cualquier otro', r.status === 200, JSON.stringify(r.data));

    // ---------- Vencido sí, cancelado no
    const vencido = await pedir('Hebillas doradas');
    await cotizar(p1, vencido, 15);
    await q(`UPDATE pedidos_cotizacion SET estado = 'Cerrado', fecha_limite = now() - interval '1 day' WHERE pedido_id = $1`, [vencido]);
    r = await elegir(emp, vencido, await idCot(vencido, p1));
    check('Elegir en un pedido vencido → 201', r.status === 201, JSON.stringify(r.data));
    const cancelado = await pedir('Remaches');
    await cotizar(p1, cancelado, 3);
    await api('DELETE', `/api/pedidos/${cancelado}`, { token: emp.token });
    check('Elegir en uno cancelado → 409', (await elegir(emp, cancelado, await idCot(cancelado, p1))).status === 409);

    // ---------- Bloqueos y cuentas suspendidas
    const conBloqueo = await pedir('Ojales');
    await cotizar(p3, conBloqueo, 5);
    await cotizar(p2, conBloqueo, 6);
    await api('PUT', `/api/bloqueos/${emp.id}`, { token: p3.token });
    check('Elegir a quien me bloqueó después de cotizar → 403', (await elegir(emp, conBloqueo, await idCot(conBloqueo, p3))).status === 403);
    await q(`UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1`, [p2.id]);
    r = await elegir(emp, conBloqueo, await idCot(conBloqueo, p2));
    check('Elegir a un proveedor suspendido → 409', r.status === 409, JSON.stringify(r.data));
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1`, [p2.id]);
    check('Sin elegir nada, el pedido sigue abierto', (await q(`SELECT estado AS "e4" FROM pedidos_cotizacion WHERE pedido_id = $1`, [conBloqueo]))[0].e4 === 'Abierto');
}
