// 53. Pedidos de cotización (lib/cotizaciones.ts): un emprendedor pide, los proveedores de la
// categoría reciben un aviso y cotizan (una cotización cada uno, editable); bloqueos, cancelar, vencer.
import { B, api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('53. Pedidos de cotización');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const emp = await crear('cotiza.emp@prueba.com', 'Emprendedor', 'Taller Que Pide');
    const emp2 = await crear('cotiza.emp2@prueba.com', 'Emprendedor', 'Taller Que Se Va');
    const p1 = await crear('cotiza.p1@prueba.com', 'Proveedor', 'Curtiembre Cotiza Uno');
    const p2 = await crear('cotiza.p2@prueba.com', 'Proveedor', 'Curtiembre Cotiza Dos');
    const p3 = await crear('cotiza.p3@prueba.com', 'Proveedor', 'Curtiembre Bloqueada');
    const p4 = await crear('cotiza.p4@prueba.com', 'Proveedor', 'Curtiembre Otra Categoria');
    const cats = await q(`SELECT categoria_id AS "id" FROM categorias_materiales ORDER BY categoria_id LIMIT 2`);
    const [cat, otraCat] = [cats[0].id, cats[1].id];
    for (const [u, c] of [[p1, cat], [p2, cat], [p3, cat], [p4, otraCat]]) {
        await api('POST', '/api/ofertas', { token: u.token, body: { titulo: 'Material para cotizar', unidad: 'por pie²', precio: 50, categoriaId: c, subasta: false } });
    }
    await api('PUT', `/api/bloqueos/${p3.id}`, { token: emp.token });
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const avisos = async (u, tipo, ref) =>
        q(`SELECT titulo AS "t", mensaje AS "m" FROM notificaciones WHERE usuario_id = $1 AND tipo = $2 AND referencia_id = $3`, [u.id, tipo, ref]);
    const pedir = (body, u = emp) => api('POST', '/api/pedidos', { token: u.token, body });
    const cotizar = (u, id, body) => api('PUT', `/api/pedidos/${id}/cotizacion`, { token: u.token, body });
    const base = { titulo: 'Cuero napa negro 1.2 mm', categoriaId: cat, cantidad: 40, unidad: 'pie²', precioMaximo: 100, dias: 7 };

    // ---------- Pedir
    check('Sin sesión → 401', (await api('POST', '/api/pedidos', { body: base })).status === 401);
    check('Un proveedor no pide → 403', (await pedir(base, p1)).status === 403);
    r = await pedir({ ...base, dias: 45 });
    check('45 días → 400 en el campo dias', r.status === 400 && r.data.campo === 'dias', JSON.stringify(r.data));
    check('Categoría que no existe → 400', (await pedir({ ...base, categoriaId: 999999 })).data?.campo === 'categoriaId');
    r = await pedir(base);
    const pedido = r.data.pedidoId;
    check('Pedir cotización → 201', r.status === 201 && pedido > 0, JSON.stringify(r.data));
    await esperar(1500);
    check('Avisa a un proveedor de esa categoría', (await avisos(p1, 'PedidoNuevo', pedido)).length === 1);
    check('…no al que publica en otra categoría', (await avisos(p4, 'PedidoNuevo', pedido)).length === 0);
    check('…ni al que está bloqueado', (await avisos(p3, 'PedidoNuevo', pedido)).length === 0);

    // ---------- Ver los abiertos
    r = await api('GET', '/api/pedidos', { token: p1.token });
    let visto = r.data.find((p) => p.id === pedido);
    check('El proveedor lo ve en los abiertos, sin cotizaciones', r.status === 200 && visto?.cotizaciones === 0 && visto.miCotizacion === null && visto.emprendedor === 'Taller Que Pide', JSON.stringify(visto));
    r = await api('GET', `/api/pedidos?categoria=${otraCat}`, { token: p1.token });
    check('Filtrar por otra categoría lo oculta', r.status === 200 && !r.data.some((p) => p.id === pedido));
    check('Distancia no válida → 400', (await api('GET', '/api/pedidos?maxKm=abc', { token: p1.token })).status === 400);
    r = await api('GET', '/api/pedidos', { token: p3.token });
    check('El proveedor bloqueado no lo ve', r.status === 200 && !r.data.some((p) => p.id === pedido));

    // ---------- Cotizar
    check('Un emprendedor no cotiza → 403', (await cotizar(emp2, pedido, { precio: 90 })).status === 403);
    check('El bloqueado no cotiza → 403', (await cotizar(p3, pedido, { precio: 90 })).status === 403);
    r = await cotizar(p1, pedido, { precio: 120 });
    check('Por encima del precio máximo → 400', r.status === 400 && r.data.campo === 'precio', JSON.stringify(r.data));
    r = await cotizar(p1, pedido, { precio: 95, nota: 'Entrego en 3 días' });
    check('Cotizar → 201 con el total', r.status === 201 && r.data.nueva === true && r.data.total === 3800, JSON.stringify(r.data));
    r = await cotizar(p1, pedido, { precio: 90, nota: 'Rebajado' });
    check('Cambiar mi precio → 200 (sin duplicar)', r.status === 200 && r.data.nueva === false);
    check('Una sola cotización por proveedor', (await q(`SELECT count(*)::int AS "n" FROM cotizaciones WHERE pedido_id = $1`, [pedido]))[0].n === 1);
    r = await cotizar(p2, pedido, { precio: 85 });
    check('Un segundo proveedor cotiza', r.status === 201);
    const recibidas = await avisos(emp, 'CotizacionRecibida', pedido);
    check('El emprendedor tiene un solo aviso agrupado (sin leer)', recibidas.length === 1 && /2 cotizaciones/.test(recibidas[0].t), JSON.stringify(recibidas));

    r = await api('GET', '/api/pedidos', { token: emp.token });
    const mio = r.data.find((p) => p.id === pedido);
    check('El emprendedor ve las cotizaciones de la más barata a la más cara',
        mio?.estado === 'Abierto' && mio.cotizaciones.map((k) => k.precio).join() === '85,90' && mio.cotizaciones[1].nota === 'Rebajado' && mio.cotizaciones[0].total === 3400,
        JSON.stringify(mio?.cotizaciones));
    r = await api('GET', '/api/pedidos', { token: p1.token });
    visto = r.data.find((p) => p.id === pedido);
    check('El proveedor ve cuántas hay y su precio, no el de los demás', visto?.cotizaciones === 2 && visto.miCotizacion?.precio === 90 && !JSON.stringify(visto).includes('"precio":85'), JSON.stringify(visto));

    // ---------- Cancelar
    check('Otro no lo cancela → 404', (await api('DELETE', `/api/pedidos/${pedido}`, { token: emp2.token })).status === 404);
    r = await api('DELETE', `/api/pedidos/${pedido}`, { token: emp.token });
    check('Cancelar → 200 y avisa a los 2 que cotizaron', r.status === 200 && r.data.avisados === 2, JSON.stringify(r.data));
    check('…les llega «Cancelaron el pedido»', (await avisos(p2, 'PedidoCerrado', pedido)).length === 1);
    check('Cotizar un pedido cancelado → 409', (await cotizar(p1, pedido, { precio: 80 })).status === 409);
    check('Cancelarlo otra vez → 409', (await api('DELETE', `/api/pedidos/${pedido}`, { token: emp.token })).status === 409);

    // ---------- Vencer: el cron lo cierra y le avisa al emprendedor
    r = await pedir({ ...base, titulo: 'Hilo encerado', precioMaximo: null, dias: 1 });
    const vence = r.data.pedidoId;
    await cotizar(p2, vence, { precio: 12 });
    await q(`UPDATE pedidos_cotizacion SET fecha_limite = now() - interval '1 minute' WHERE pedido_id = $1`, [vence]);
    check('Cotizar uno vencido → 409', (await cotizar(p1, vence, { precio: 10 })).status === 409);
    r = await api('GET', '/api/pedidos', { token: emp.token });
    check('Vencido se ve como «Cerrado» antes del cron', r.data.find((p) => p.id === vence)?.estado === 'Cerrado');
    const cron = await fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    const [{ cerrado: estado }] = await q(`SELECT estado AS "cerrado" FROM pedidos_cotizacion WHERE pedido_id = $1`, [vence]);
    check('El cron lo pasa a Cerrado', cron.pedidosCerrados >= 1 && estado === 'Cerrado', JSON.stringify(cron));
    const fin = await avisos(emp, 'PedidoCerrado', vence);
    check('…y le avisa al emprendedor con cuántas recibió', fin.length === 1 && /1 cotización/.test(fin[0].m), JSON.stringify(fin));

    // ---------- Como mucho 10 abiertos
    await q(
        `INSERT INTO pedidos_cotizacion (emprendedor_id, titulo, categoria_id, cantidad, unidad, fecha_limite)
         SELECT $1, 'Relleno ' || g, $2, 1, 'par', now() + interval '1 day' FROM generate_series(1, 10) g`,
        [emp.id, cat]
    );
    check('Con 10 pedidos abiertos → 409', (await pedir(base)).status === 409);

    // ---------- Descargar mis datos y eliminar la cuenta
    r = await pedir({ ...base, titulo: 'Forro de cerdo' }, emp2);
    const suyo = r.data.pedidoId;
    await cotizar(p1, suyo, { precio: 30 });
    const datos = await (await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + emp2.token } })).json();
    check('Mis datos incluye mis pedidos de cotización', datos.pedidosDeCotizacion?.length === 1 && datos.pedidosDeCotizacion[0].cotizacionesRecibidas === 1, JSON.stringify(datos.pedidosDeCotizacion));
    const delProv = await (await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + p1.token } })).json();
    check('…y las cotizaciones que mandé', delProv.cotizacionesEnviadas?.some((k) => k.pedido === 'Forro de cerdo'));
    r = await api('DELETE', '/api/cuenta', { token: emp2.token, body: { contrasena: 'Clave123' } });
    const quedan = await q(`SELECT count(*)::int AS "n" FROM pedidos_cotizacion WHERE emprendedor_id = $1`, [emp2.id]);
    check('Al eliminar la cuenta se borran sus pedidos (y sus cotizaciones)', r.status === 200 && quedan[0].n === 0, JSON.stringify(r.data));
}
