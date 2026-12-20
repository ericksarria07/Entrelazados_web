// 45. Verificación en dos pasos (lib/dos-pasos.ts)
// En las pruebas no hay correo configurado: el método "correo" se prueba poniéndolo en la base y
// guardando un código conocido (mismo hash que usa el servidor).
import { createHash } from 'node:crypto';
import { api, check, cookieSesion, seccion, q } from '../contexto.mjs';
import { codigoTotp, pasoActual } from '../../../lib/dos-pasos-reglas.ts';

// La cookie "dos_pasos" de una respuesta: { valor, atributos } o null
function cookieDesafio(setCookie = []) {
    const linea = setCookie.find((c) => c.startsWith('dos_pasos='));
    if (!linea) return null;
    const [par, ...resto] = linea.split(';');
    return { valor: decodeURIComponent(par.slice('dos_pasos='.length)), atributos: resto.map((a) => a.trim().toLowerCase()) };
}

export default async function correr(ctx) {
    let r;
    seccion('45. Verificación en dos pasos');
    const correo = 'dos.pasos@prueba.com';
    await ctx.reg(correo, 'Emprendedor', { nombre: 'Taller Dos Pasos' });
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
    const id = (await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]))[0].UsuarioID;
    const limpiarLimites = () => q(`DELETE FROM limites_uso WHERE clave LIKE 'codigoDosPasos:%' OR clave LIKE 'clave:%' OR clave LIKE 'envioCodigo:%'`);
    const otro = (await ctx.login(correo, 'Clave123')).data.token; // otro dispositivo
    let token = (await ctx.login(correo, 'Clave123')).data.token;
    const post = (ruta, body, t = token) => api('POST', ruta, { token: t, body });

    // ---------- Estado e inicio
    r = await api('GET', '/api/cuenta/dos-pasos', { token });
    check('Estado: apagada y sin correo para elegir (no hay correo en las pruebas)', r.status === 200 && r.data.metodo === null && r.data.correoDisponible === false && r.data.obligatoria === false, JSON.stringify(r.data));
    check('Sin sesión → 401', (await post('/api/cuenta/dos-pasos/iniciar', { metodo: 'app' }, null)).status === 401);
    check('Método que no existe → 400', (await post('/api/cuenta/dos-pasos/iniciar', { metodo: 'sms' })).status === 400);
    check('Por correo sin correo configurado → 503', (await post('/api/cuenta/dos-pasos/iniciar', { metodo: 'correo' })).status === 503);
    r = await post('/api/cuenta/dos-pasos/iniciar', { metodo: 'app' });
    const secreto = r.data.secreto;
    check('Con app: QR, clave base32 y enlace otpauth://', r.status === 200 && /^data:image\/png;base64,/.test(r.data.qr) && /^[A-Z2-7]{32}$/.test(secreto) && r.data.enlace.startsWith('otpauth://totp/EntreLazados') && r.data.enlace.includes(`secret=${secreto}`), JSON.stringify({ ...r.data, qr: r.data.qr?.slice(0, 30) }));
    check('…todavía no está activa', (await q(`SELECT dos_pasos_metodo FROM usuarios WHERE usuario_id = $1`, [id]))[0].dos_pasos_metodo === null);

    r = await post('/api/cuenta/dos-pasos/confirmar', { codigo: '000000' });
    check('Confirmar con un código equivocado → 403 (no 401) y la sesión sigue', r.status === 403 && r.data.campo === 'codigo' && (await api('GET', '/api/sesion', { token })).status === 200, JSON.stringify(r));
    const paso = pasoActual();
    r = await post('/api/cuenta/dos-pasos/confirmar', { codigo: codigoTotp(secreto, paso) });
    const nueva = cookieSesion(r.setCookie);
    let respaldo = r.data.codigos || [];
    check('Confirmar con el código de la app → activa y da 8 códigos de respaldo', r.status === 200 && respaldo.length === 8 && respaldo.every((c) => /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(c)) && new Set(respaldo).size === 8, JSON.stringify(r.data));
    check('…con una cookie de sesión nueva; la otra sesión se cerró', !!nueva?.valor && (await api('GET', '/api/sesion', { token: nueva.valor })).status === 200 && (await api('GET', '/api/sesion', { token: otro })).status === 401);
    token = nueva.valor;
    const fila = (await q(`SELECT dos_pasos_metodo, dos_pasos_secreto, (SELECT count(*)::int FROM codigos_recuperacion WHERE usuario_id = $1) AS n, (SELECT string_agg(codigo_hash, ',') FROM codigos_recuperacion WHERE usuario_id = $1) AS hashes FROM usuarios WHERE usuario_id = $1`, [id]))[0];
    check('…en la base: método app, el secreto y 8 códigos guardados con hash (no en claro)', fila.dos_pasos_metodo === 'app' && fila.dos_pasos_secreto === secreto && fila.n === 8 && !respaldo.some((c) => fila.hashes.includes(c)), JSON.stringify(fila));
    r = await api('GET', '/api/cuenta/dos-pasos', { token });
    check('Estado: activa con app y 8 códigos', r.data.metodo === 'app' && r.data.codigosRestantes === 8, JSON.stringify(r.data));
    check('Iniciar otra vez con la activa → 409', (await post('/api/cuenta/dos-pasos/iniciar', { metodo: 'app' })).status === 409);

    // ---------- Entrar
    await limpiarLimites(); // el código equivocado de Mi perfil cuenta en el mismo límite
    const entrar = () => api('POST', '/api/login', { body: { email: correo, password: 'Clave123' } });
    r = await entrar();
    let desafio = cookieDesafio(r.setCookie);
    check('Entrar con la contraseña ya no abre la sesión: pide el código', r.status === 200 && r.data.dosPasos === true && r.data.metodo === 'app' && !cookieSesion(r.setCookie) && !('id' in r.data), JSON.stringify(r.data));
    check('…y deja la cookie dos_pasos: httpOnly, solo para /api/login, 10 minutos', !!desafio && desafio.atributos.includes('httponly') && desafio.atributos.includes('path=/api/login') && desafio.atributos.includes('max-age=600'), JSON.stringify(desafio));
    check('La cookie del desafío NO sirve como sesión', (await api('GET', '/api/sesion', { token: desafio.valor })).status === 401 && (await api('GET', '/api/sesion', { cookie: `sesion=${desafio.valor}` })).status === 401);
    const codigo = (cuerpo, d = desafio) => api('POST', '/api/login/codigo', { cookie: d ? `dos_pasos=${d.valor}` : undefined, body: cuerpo });
    r = await codigo({ codigo: '123456' }, null);
    check('Código sin la cookie del desafío → 401 y pide volver a empezar', r.status === 401 && r.data.reiniciar === true, JSON.stringify(r));
    r = await codigo({ codigo: '123456' }, { valor: 'inventado' });
    check('…con una cookie inventada → 401', r.status === 401 && r.data.reiniciar === true);
    check('Sin código → 400', (await codigo({})).status === 400);
    r = await codigo({ codigo: '000000' });
    check('Código equivocado → 401', r.status === 401 && r.data.campo === 'codigo' && !r.data.reiniciar, JSON.stringify(r));
    r = await codigo({ codigo: codigoTotp(secreto, paso) });
    check('El mismo código que se usó para activar no sirve otra vez', r.status === 401, JSON.stringify(r));
    const codigoSiguiente = codigoTotp(secreto, paso + 1);
    r = await codigo({ codigo: codigoSiguiente.slice(0, 3) + ' ' + codigoSiguiente.slice(3) });
    const sesionApp = cookieSesion(r.setCookie);
    check('Código de la app (con espacio) → abre la sesión y borra el desafío', r.status === 200 && !!sesionApp?.valor && r.data.id === id && r.data.codigosRestantes === undefined && r.setCookie.some((c) => c.startsWith('dos_pasos=;')), JSON.stringify(r.data));
    check('…la sesión sirve', (await api('GET', '/api/sesion', { token: sesionApp.valor })).status === 200);
    desafio = cookieDesafio((await entrar()).setCookie);
    check('Un código de la app no sirve dos veces', (await codigo({ codigo: codigoSiguiente })).status === 401);

    r = await codigo({ codigo: respaldo[0] });
    check('Código de respaldo → entra y dice cuántos quedan (7)', r.status === 200 && r.data.codigosRestantes === 7 && !!cookieSesion(r.setCookie), JSON.stringify(r.data));
    desafio = cookieDesafio((await entrar()).setCookie);
    check('…el mismo código de respaldo no sirve dos veces', (await codigo({ codigo: respaldo[0] })).status === 401);
    await limpiarLimites();
    r = await codigo({ codigo: respaldo[1].toLowerCase().replace('-', ' ') });
    check('…se acepta en minúsculas y con espacio en vez de guion', r.status === 200 && r.data.codigosRestantes === 6, JSON.stringify(r.data));

    await limpiarLimites();
    desafio = cookieDesafio((await entrar()).setCookie);
    for (let i = 0; i < 5; i++) await codigo({ codigo: String(100000 + i) });
    r = await codigo({ codigo: respaldo[2] });
    check('Tras 5 códigos equivocados → 429 aunque el sexto sea bueno, y borra el desafío', r.status === 429 && r.setCookie.some((c) => c.startsWith('dos_pasos=;')), JSON.stringify(r));
    await limpiarLimites();
    const juntos = (await Promise.all(Array.from({ length: 20 }, (_, i) => codigo({ codigo: String(200000 + i) })))).map((x) => x.status);
    check('…con 20 códigos equivocados a la vez solo se prueban 5 y los demás → 429', juntos.filter((s) => s === 401).length === 5 && juntos.filter((s) => s === 429).length === 15, juntos.join(','));
    await limpiarLimites();

    desafio = cookieDesafio((await entrar()).setCookie);
    await q(`UPDATE usuarios SET version_sesion = version_sesion + 1 WHERE usuario_id = $1`, [id]);
    r = await codigo({ codigo: respaldo[2] });
    check('Si la contraseña cambió (versión nueva) mientras tanto, el desafío ya no sirve', r.status === 401 && r.data.reiniciar === true, JSON.stringify(r));
    token = (await (async () => { desafio = cookieDesafio((await entrar()).setCookie); return cookieSesion((await codigo({ codigo: respaldo[2] })).setCookie).valor; })());

    // ---------- Códigos nuevos, descargar mis datos y desactivar
    check('Códigos nuevos con contraseña equivocada → 403', (await post('/api/cuenta/dos-pasos/codigos-respaldo', { contrasena: 'mala' })).status === 403);
    await limpiarLimites();
    r = await post('/api/cuenta/dos-pasos/codigos-respaldo', { contrasena: 'Clave123' });
    const viejos = respaldo;
    respaldo = r.data.codigos || [];
    check('Códigos de respaldo nuevos → 8 distintos a los anteriores', r.status === 200 && respaldo.length === 8 && !respaldo.some((c) => viejos.includes(c)), JSON.stringify(r.data));
    desafio = cookieDesafio((await entrar()).setCookie);
    check('…los anteriores ya no sirven', (await codigo({ codigo: viejos[5] })).status === 401);

    r = await api('GET', '/api/cuenta/datos', { token });
    const texto = JSON.stringify(r.data);
    check('Descargar mis datos dice el método, sin el secreto ni los códigos', r.status === 200 && r.data.cuenta?.verificacionDosPasos === 'app' && !texto.includes(secreto) && !respaldo.some((c) => texto.includes(c)));

    check('Desactivar sin código → 400', (await post('/api/cuenta/dos-pasos/desactivar', { contrasena: 'Clave123' })).status === 400);
    check('…con la contraseña equivocada → 403', (await post('/api/cuenta/dos-pasos/desactivar', { contrasena: 'mala', codigo: respaldo[0] })).status === 403);
    await limpiarLimites();
    check('…con un código equivocado → 403 (no 401)', (await post('/api/cuenta/dos-pasos/desactivar', { contrasena: 'Clave123', codigo: '000000' })).status === 403);
    r = await post('/api/cuenta/dos-pasos/desactivar', { contrasena: 'Clave123', codigo: respaldo[0] });
    const tras = cookieSesion(r.setCookie);
    check('…con contraseña y un código de respaldo → se apaga, con cookie nueva', r.status === 200 && !!tras?.valor && (await api('GET', '/api/sesion', { token: tras.valor })).status === 200, JSON.stringify(r.data));
    const apagada = (await q(`SELECT dos_pasos_metodo, dos_pasos_secreto, (SELECT count(*)::int FROM codigos_recuperacion WHERE usuario_id = $1) AS n FROM usuarios WHERE usuario_id = $1`, [id]))[0];
    check('…sin secreto ni códigos en la base', apagada.dos_pasos_metodo === null && apagada.dos_pasos_secreto === null && apagada.n === 0, JSON.stringify(apagada));
    r = await entrar();
    check('…y entrar vuelve a abrir la sesión con la contraseña sola', r.status === 200 && !!cookieSesion(r.setCookie) && !r.data.dosPasos);
    token = cookieSesion(r.setCookie).valor;

    // ---------- Método correo (puesto en la base)
    await q(`UPDATE usuarios SET dos_pasos_metodo = 'correo' WHERE usuario_id = $1`, [id]);
    r = await entrar();
    desafio = cookieDesafio(r.setCookie);
    check('Por correo, sin correo configurado: igual pide el código y sugiere uno de respaldo', r.status === 200 && r.data.metodo === 'correo' && /respaldo/.test(r.data.message) && !!desafio, JSON.stringify(r.data));
    check('Reenviar el código sin correo configurado → 503', (await api('POST', '/api/login/codigo/reenviar', { cookie: `dos_pasos=${desafio.valor}` })).status === 503);
    const conocido = '482913';
    await q(`INSERT INTO codigos_dos_pasos (usuario_id, proposito, codigo_hash, vence) VALUES ($1, 'entrar', $2, now() + interval '10 minutes')
             ON CONFLICT (usuario_id, proposito) DO UPDATE SET codigo_hash = EXCLUDED.codigo_hash, vence = EXCLUDED.vence, intentos = 0`,
        [id, createHash('sha256').update(`${id}:${conocido}`).digest('hex')]);
    check('Código del correo equivocado → 401', (await codigo({ codigo: '111111' })).status === 401);
    r = await codigo({ codigo: conocido });
    check('Código del correo correcto → abre la sesión y el código se borra', r.status === 200 && !!cookieSesion(r.setCookie) && (await q(`SELECT count(*)::int n FROM codigos_dos_pasos WHERE usuario_id = $1`, [id]))[0].n === 0, JSON.stringify(r.data));
    await q(`INSERT INTO codigos_dos_pasos (usuario_id, proposito, codigo_hash, vence) VALUES ($1, 'entrar', $2, now() - interval '1 minute')`,
        [id, createHash('sha256').update(`${id}:${conocido}`).digest('hex')]);
    desafio = cookieDesafio((await entrar()).setCookie);
    check('Un código del correo vencido no sirve', (await codigo({ codigo: conocido })).status === 401);
    await limpiarLimites();

    // ---------- Administrador
    r = await api('GET', '/api/cuenta/dos-pasos', { token: ctx.admin.token });
    check('Admin: el estado dice que es obligatoria', r.data.metodo === 'app' && r.data.obligatoria === true, JSON.stringify(r.data));
    r = await api('POST', '/api/cuenta/dos-pasos/desactivar', { token: ctx.admin.token, body: { contrasena: 'Admin123!', codigo: '000000' } });
    check('…y no la puede desactivar (403)', r.status === 403 && /administrador/.test(r.data.message), JSON.stringify(r));
    r = await api('GET', `/api/admin/usuarios?pagina=1&buscar=${encodeURIComponent(correo)}`, { token: ctx.admin.token });
    check('Admin: la lista dice que tiene dos pasos y por qué método', r.data.datos?.[0]?.DosPasos === 'correo', JSON.stringify(r.data.datos?.[0]));
    check('Quitarla siendo otra cuenta (no admin) → 403', (await api('DELETE', `/api/admin/usuarios/${id}/dos-pasos`, { token: ctx.e1.token })).status === 403);
    r = await api('DELETE', `/api/admin/usuarios/${id}/dos-pasos`, { token: ctx.admin.token });
    check('El admin se la quita → 200 y se cierran sus sesiones', r.status === 200 && (await api('GET', '/api/sesion', { token })).status === 401, JSON.stringify(r));
    check('…otra vez → 409; un usuario que no existe → 404', (await api('DELETE', `/api/admin/usuarios/${id}/dos-pasos`, { token: ctx.admin.token })).status === 409 && (await api('DELETE', '/api/admin/usuarios/999999/dos-pasos', { token: ctx.admin.token })).status === 404);
    r = await entrar();
    check('…y entra con la contraseña sola', r.status === 200 && !r.data.dosPasos && !!cookieSesion(r.setCookie));
}
