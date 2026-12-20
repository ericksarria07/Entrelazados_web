// 46. Errores del servidor (lib/errores.ts): se guardan, se agrupan, se avisan una vez y se ven en /admin.
// Para provocar un error de verdad se renombra un momento una tabla (y se devuelve en finally).
import fs from 'node:fs';
import { api, check, LOG_SERVIDOR, seccion, q } from '../contexto.mjs';

const CRON = { headers: { authorization: 'Bearer secreto-cron-pruebas' } };

async function sinTabla(tabla, fn) {
    await q(`ALTER TABLE ${tabla} RENAME TO ${tabla}_oculta`);
    try {
        return await fn();
    } finally {
        await q(`ALTER TABLE ${tabla}_oculta RENAME TO ${tabla}`);
    }
}

export default async function correr(ctx) {
    let r;
    seccion('46. Errores del servidor');
    await q(`DELETE FROM errores_servidor`);
    const filas = () => q(`SELECT ruta, metodo, mensaje, pila, veces, avisado_en, resuelto_en FROM errores_servidor ORDER BY error_id`);

    // ---------- Se guardan
    const respuestas = await sinTabla('favoritos', async () => [
        await api('GET', '/api/favoritos', { token: ctx.e1.token }),
        await api('GET', '/api/favoritos?pagina=1', { token: ctx.e1.token }),
    ]);
    check('Un error que nadie esperaba sigue respondiendo 500 genérico (sin detalles de la base)', respuestas.every((x) => x.status === 500 && x.data.message === 'Error interno del servidor.'), JSON.stringify(respuestas.map((x) => x.data)));
    let [fila] = await filas();
    check('…y queda guardado una sola vez, con veces = 2 (mismo error, aunque cambie la consulta)', (await filas()).length === 1 && fila?.veces === 2 && fila.metodo === 'GET' && fila.ruta === '/api/favoritos', JSON.stringify(await filas()));
    check('…con el mensaje y dónde pasó', /favoritos/.test(fila.Mensaje) && typeof fila.pila === 'string' && fila.pila.length > 0);

    r = await sinTabla('categorias_materiales', () => api('GET', '/api/categorias'));
    check('Las rutas con respaldo también lo guardan (y responden su respaldo)', r.status === 500 && Array.isArray(r.data) && (await filas()).some((f) => f.ruta === '/api/categorias'), JSON.stringify(r));

    // ---------- Panel de administración
    check('Otra cuenta no los ve → 403', (await api('GET', '/api/admin/errores', { token: ctx.e1.token })).status === 403);
    check('Sin sesión → 401', (await api('GET', '/api/admin/errores')).status === 401);
    r = await api('GET', '/api/admin/errores?pagina=1', { token: ctx.admin.token });
    const [primero] = r.data.datos ?? [];
    check('El admin los ve: abiertos, el más reciente primero, con ruta, veces y fechas', r.status === 200 && r.data.abiertos === 2 && r.data.total === 2 && primero?.ruta === '/api/categorias' && primero.veces === 1 && primero.avisado === false && !!primero.primeraVez, JSON.stringify(r.data));

    // ---------- Aviso por correo (en las pruebas, sin correo: va al log)
    const antes = fs.readFileSync(LOG_SERVIDOR, 'utf8').length;
    r = await api('GET', '/api/cron/cerrar-subastas', CRON);
    check('La corrida de cada hora avisa los 2 errores nuevos', r.status === 200 && r.data.erroresAvisados === 2, JSON.stringify(r.data));
    await new Promise((listo) => setTimeout(listo, 300));
    const log = fs.readFileSync(LOG_SERVIDOR, 'utf8').slice(antes);
    const aviso = log.slice(log.indexOf('Aviso de errores'));
    check('…el aviso dice la ruta y cuántas veces, sin la pila', log.includes('Aviso de errores') && aviso.includes('GET /api/favoritos (2 veces)') && !/\n\s+at /.test(aviso.split('\n').slice(0, 4).join('\n')), aviso.slice(0, 400));
    r = await api('GET', '/api/cron/cerrar-subastas', CRON);
    check('…y no repite lo ya avisado', r.data.erroresAvisados === 0, JSON.stringify(r.data));

    // ---------- Resolver
    const idFavoritos = (await q(`SELECT error_id FROM errores_servidor WHERE ruta = '/api/favoritos'`))[0].error_id;
    check('Marcar como resuelto siendo otra cuenta → 403', (await api('PUT', `/api/admin/errores/${idFavoritos}/resuelto`, { token: ctx.e1.token })).status === 403);
    r = await api('PUT', `/api/admin/errores/${idFavoritos}/resuelto`, { token: ctx.admin.token });
    check('El admin lo marca como resuelto', r.status === 200, JSON.stringify(r));
    check('…otra vez → 409; uno que no existe → 404; un id raro → 400',
        (await api('PUT', `/api/admin/errores/${idFavoritos}/resuelto`, { token: ctx.admin.token })).status === 409
        && (await api('PUT', '/api/admin/errores/999999/resuelto', { token: ctx.admin.token })).status === 404
        && (await api('PUT', '/api/admin/errores/abc/resuelto', { token: ctx.admin.token })).status === 400);
    r = await api('GET', '/api/admin/errores?estado=resueltos&pagina=1', { token: ctx.admin.token });
    check('…sale en «Resueltos» y quedan 1 abierto', r.data.total === 1 && r.data.datos[0].resuelto && r.data.abiertos === 1, JSON.stringify(r.data));

    await sinTabla('favoritos', () => api('GET', '/api/favoritos', { token: ctx.e1.token }));
    [fila] = (await filas()).filter((f) => f.ruta === '/api/favoritos');
    check('Si un error resuelto vuelve a pasar, se reabre (veces 3) y se avisa otra vez', fila.resuelto_en === null && fila.avisado_en === null && fila.veces === 3, JSON.stringify(fila));
    r = await api('GET', '/api/cron/cerrar-subastas', CRON);
    check('…la corrida lo avisa de nuevo', r.data.erroresAvisados === 1, JSON.stringify(r.data));

    // ---------- Limpieza
    await q(`UPDATE errores_servidor SET resuelto_en = now() - interval '91 days'`);
    r = await api('GET', '/api/cron/cerrar-subastas', CRON);
    check('Los resueltos hace más de 90 días se borran', r.data.erroresBorrados === 2 && (await filas()).length === 0, JSON.stringify(r.data));
}
