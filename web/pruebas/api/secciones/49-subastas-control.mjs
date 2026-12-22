// 48. Manejar una subasta aparte (lib/subastas-reglas.ts): cancelarla o cambiar su duración sin pujas,
// precio mínimo (cierra sin venta si no se alcanza) y alargar el cierre con una puja al final.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('48. Manejar subastas aparte');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('subctl.prov@prueba.com', 'Proveedor', 'Curtiembre Control');
    const otro = await crear('subctl.otro@prueba.com', 'Proveedor', 'Curtiembre Ajena');
    const e1 = await crear('subctl.e1@prueba.com', 'Emprendedor', 'Taller Control Uno');
    const e2 = await crear('subctl.e2@prueba.com', 'Emprendedor', 'Taller Control Dos');
    const [{ CategoriaID: categoriaId }] = await q(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    const nueva = (body) => api('POST', '/api/subastas', { token: prov.token, body: { tituloLote: 'Cuero de control', categoriaId, precioBase: 100, dias: 7, ...body } });
    const editar = (id, body, u = prov) => api('PATCH', `/api/subastas/${id}`, { token: u.token, body });
    const cancelar = (id, u = prov) => api('DELETE', `/api/subastas/${id}`, { token: u.token });
    const fila = async (id) => (await q(`SELECT estado, fecha_inicio, fecha_fin, precio_minimo, extensiones FROM subastas WHERE subasta_id = $1`, [id]))[0];
    const enLista = async (id, u) => (await api('GET', `/api/subastas?proveedorId=${prov.id}`, u ? { token: u.token } : {})).data.find((s) => s.SubastaID === id);
    const pujar = (u, subastaId, montoPuja) => api('POST', '/api/pujas', { token: u.token, body: { subastaId, montoPuja } });

    // ---------- Crear con precio mínimo
    r = await nueva({ precioMinimo: 100 });
    check('Precio mínimo igual al base → 400', r.status === 400 && r.data.campo === 'precioMinimo', JSON.stringify(r.data));
    r = await nueva({ precioMinimo: 150 });
    const conMinimo = r.data.subastaId;
    check('Crear con precio mínimo → 201', r.status === 201 && Number((await fila(conMinimo)).PrecioMinimo) === 150, JSON.stringify(r.data));
    let s = await enLista(conMinimo, e1);
    check('Quien puja ve que tiene mínimo, pero no el monto', s?.TienePrecioMinimo === true && s.MinimoAlcanzado === false && s.PrecioMinimo === undefined, JSON.stringify(s));
    check('…sin sesión tampoco ve el monto', (await enLista(conMinimo)).PrecioMinimo === undefined);
    check('Su proveedor sí ve el monto', Number((await enLista(conMinimo, prov)).PrecioMinimo) === 150);

    // ---------- Editar sin pujas
    check('Otro proveedor no la edita → 403', (await editar(conMinimo, { dias: 3 }, otro)).status === 403);
    check('Un emprendedor tampoco → 403', (await editar(conMinimo, { dias: 3 }, e1)).status === 403);
    check('Sin cambios → 400', (await editar(conMinimo, {})).status === 400);
    check('15 días → 400', (await editar(conMinimo, { dias: 15 })).status === 400);
    r = await editar(conMinimo, { dias: 3 });
    const f = await fila(conMinimo);
    const dias = Math.round((new Date(f.FechaFin) - new Date(f.FechaInicio)) / 86400000);
    check('Cambiar la duración a 3 días desde que abrió', r.status === 200 && dias === 3, JSON.stringify(r.data));
    await q(`UPDATE subastas SET fecha_inicio = now() - interval '2 days 23 hours 30 minutes' WHERE subasta_id = $1`, [conMinimo]);
    r = await editar(conMinimo, { dias: 3 });
    check('Si cerraría en menos de 1 hora → 400', r.status === 400 && r.data.campo === 'dias', JSON.stringify(r.data));
    await q(`UPDATE subastas SET fecha_inicio = now() WHERE subasta_id = $1`, [conMinimo]);
    r = await editar(conMinimo, { precioMinimo: 90 });
    check('Precio mínimo menor que el base → 400', r.status === 400);
    r = await editar(conMinimo, { precioMinimo: null });
    check('Quitar el precio mínimo', r.status === 200 && (await fila(conMinimo)).PrecioMinimo === null);
    r = await editar(conMinimo, { precioMinimo: 200 });
    check('Ponerlo otra vez (C$200)', r.status === 200 && Number((await fila(conMinimo)).PrecioMinimo) === 200);

    // ---------- Con pujas ya no se cambia ni se cancela
    r = await pujar(e1, conMinimo, 120);
    check('Una puja por debajo del mínimo se acepta', r.status === 200, JSON.stringify(r.data));
    check('…y sigue «sin alcanzar»', (await enLista(conMinimo, e2)).MinimoAlcanzado === false);
    check('Con pujas no se edita → 409', (await editar(conMinimo, { dias: 5 })).status === 409);
    check('…ni se cancela → 409', (await cancelar(conMinimo)).status === 409);

    // ---------- Cierra sin venta si no llega al mínimo
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [conMinimo]);
    r = await api('POST', '/api/admin/subastas/cerrar-vencidas', { token: ctx.admin.token });
    const cierre = r.data?.cerradas?.find((c) => c.subastaId === conMinimo);
    check('Al cerrar sin llegar al mínimo: sin ganador ni trato', cierre && cierre.ganadorId === null && cierre.sinVenta === true && cierre.monto === 120, JSON.stringify(cierre));
    const tratos = (await q(`SELECT count(*)::int n FROM tratos_cerrados WHERE tipo_origen = 'Subasta' AND origen_id = $1`, [conMinimo]))[0].n;
    check('…no se registra trato y queda Finalizada', tratos === 0 && (await fila(conMinimo)).Estado === 'Finalizada');
    const avisos = await q(`SELECT usuario_id, titulo FROM notificaciones WHERE tipo = 'SubastaTerminada' AND referencia_id = $1`, [conMinimo]);
    check('…avisa al proveedor y a quien pujó', avisos.some((a) => a.UsuarioID === prov.id && /precio mínimo/.test(a.Titulo)) && avisos.some((a) => a.UsuarioID === e1.id && /sin venta/.test(a.Titulo)), JSON.stringify(avisos));
    r = await api('GET', '/api/reportes?meses=3', { token: prov.token });
    check('Reportes: cuenta como «Sin venta»', r.data?.estadoSubastas?.find((e) => e.estado === 'Sin venta')?.total >= 1, JSON.stringify(r.data?.estadoSubastas));

    // ---------- Llega al mínimo: se vende
    const llega = (await nueva({ precioMinimo: 150 })).data.subastaId;
    await pujar(e1, llega, 160);
    check('Una puja que llega al mínimo: «alcanzado»', (await enLista(llega, e2)).MinimoAlcanzado === true);
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [llega]);
    r = await api('POST', '/api/admin/subastas/cerrar-vencidas', { token: ctx.admin.token });
    const cierre2 = r.data?.cerradas?.find((c) => c.subastaId === llega);
    check('…y al cerrar hay ganador y trato', cierre2?.ganadorId === e1.id && cierre2.sinVenta === false && !!cierre2.tratoId, JSON.stringify(cierre2));

    // ---------- Alargar al final
    const final = (await nueva({})).data.subastaId;
    await q(`UPDATE subastas SET fecha_fin = now() + interval '2 minutes' WHERE subasta_id = $1`, [final]);
    r = await pujar(e1, final, 110);
    let ff = await fila(final);
    // Con el reloj de la base: el de la máquina que corre las pruebas puede estar corrido unos segundos
    const falta = (await q(`SELECT (extract(epoch FROM fecha_fin - now()) / 60)::float8 AS "min1" FROM subastas WHERE subasta_id = $1`, [final]))[0].min1;
    check('Una puja con 2 min restantes alarga el cierre a ~5 min', r.status === 200 && ff.Extensiones === 1 && falta > 4 && falta <= 5.1, `${falta} min, ${ff.Extensiones}`);
    await q(`UPDATE subastas SET fecha_fin = now() + interval '3 hours' WHERE subasta_id = $1`, [final]);
    await pujar(e2, final, 120);
    ff = await fila(final);
    check('Con tiempo de sobra no se alarga', ff.Extensiones === 1 && (new Date(ff.FechaFin) - Date.now()) / 60000 > 170);
    await q(`UPDATE subastas SET fecha_fin = now() + interval '2 minutes', extensiones = 12 WHERE subasta_id = $1`, [final]);
    const antes = new Date((await fila(final)).FechaFin).getTime();
    await pujar(e1, final, 130);
    ff = await fila(final);
    check('Con el tope de extensiones ya no se alarga', ff.Extensiones === 12 && new Date(ff.FechaFin).getTime() === antes);

    // ---------- Cancelar sin pujas
    const sinPujas = (await nueva({})).data.subastaId;
    check('Otro proveedor no la cancela → 403', (await cancelar(sinPujas, otro)).status === 403);
    r = await cancelar(sinPujas);
    check('Cancelar una subasta propia sin pujas', r.status === 200 && (await fila(sinPujas)).Estado === 'Cancelada', JSON.stringify(r.data));
    check('…ya no aparece en la lista', !(await enLista(sinPujas, e1)));
    r = await pujar(e1, sinPujas, 500);
    check('…y pujar en ella → 409', r.status === 409 && /cancelada/.test(r.data.message), JSON.stringify(r.data));
    check('Cancelarla otra vez → 409', (await cancelar(sinPujas)).status === 409);
    check('Una que no existe → 404', (await cancelar(999999999)).status === 404);
}
