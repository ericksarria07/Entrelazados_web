// 42. Correo por mensajes sin leer: la corrida de cada hora elige a quién avisar (sin correo
// configurado solo lo dice, no marca a nadie) y la casilla de Mi perfil lo apaga.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('42. Correo por mensajes sin leer');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const ana = await crear('sinleer.ana@prueba.com', 'Emprendedor', 'Taller Sin Leer');
    const beto = await crear('sinleer.beto@prueba.com', 'Proveedor', 'Curtiembre Sin Leer');
    const carla = await crear('sinleer.carla@prueba.com', 'Proveedor', 'Tenería Sin Leer');
    const enviar = (de, para, texto) => api('POST', '/api/chat/enviar', { token: de.token, body: { destinatarioId: para.id, texto } });
    const envejecer = (para, horas) => q(`UPDATE mensajes_chat SET fecha_envio = now() - $2::interval WHERE destinatario_id = $1`, [para.id, `${horas} hours`]);
    const corrida = async () => (await api('GET', '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } })).data;
    const avisaA = async (u) => (await corrida()).avisosChatSinCorreo?.includes(u.id);

    r = await enviar(beto, ana, 'Hola, ¿todavía necesita suela?');
    check('Se envía un mensaje', r.status === 200, JSON.stringify(r.data));
    r = await corrida();
    check('La corrida responde con a quién avisaría (sin correo configurado)', Array.isArray(r.avisosChatSinCorreo) && r.avisosChat === 0, JSON.stringify(r));
    check('Un mensaje de hace menos de 1 hora no avisa', !r.avisosChatSinCorreo.includes(ana.id));
    await envejecer(ana, 2);
    check('Sin leer desde hace más de 1 hora → avisa', await avisaA(ana));
    check('Sin correo configurado no marca a nadie', (await q(`SELECT ultimo_aviso_chat AS ua FROM usuarios WHERE usuario_id = $1`, [ana.id]))[0].ua === null);

    // Ya avisado hace poco: espera 24 h y solo cuenta lo que llegó después
    await q(`UPDATE usuarios SET ultimo_aviso_chat = now() - interval '3 hours' WHERE usuario_id = $1`, [ana.id]);
    check('Avisado hace 3 horas → no vuelve a avisar', !(await avisaA(ana)));
    await envejecer(ana, 30); // llegaron antes del último aviso
    await q(`UPDATE usuarios SET ultimo_aviso_chat = now() - interval '25 hours' WHERE usuario_id = $1`, [ana.id]);
    check('Avisado hace 25 horas pero sin mensajes nuevos → no avisa por los mismos', !(await avisaA(ana)));
    await enviar(carla, ana, 'Tengo cuero graso');
    await q(`UPDATE mensajes_chat SET fecha_envio = now() - interval '2 hours' WHERE destinatario_id = $1 AND remitente_id = $2`, [ana.id, carla.id]);
    check('…y con un mensaje nuevo sin leer → avisa', await avisaA(ana));

    // Bloquear a quien escribió: sus mensajes no cuentan
    await q(`UPDATE usuarios SET ultimo_aviso_chat = NULL WHERE usuario_id = $1`, [ana.id]);
    await api('PUT', `/api/bloqueos/${beto.id}`, { token: ana.token });
    await api('PUT', `/api/bloqueos/${carla.id}`, { token: ana.token });
    check('Los mensajes de personas bloqueadas no avisan', !(await avisaA(ana)));
    await api('DELETE', `/api/bloqueos/${beto.id}`, { token: ana.token });
    await api('DELETE', `/api/bloqueos/${carla.id}`, { token: ana.token });
    check('Al desbloquear vuelven a contar', await avisaA(ana));

    // Leerlos quita el aviso
    await api('GET', `/api/chat/mensajes?destinatarioId=${beto.id}`, { token: ana.token });
    await api('GET', `/api/chat/mensajes?destinatarioId=${carla.id}`, { token: ana.token });
    const sinLeer = (await q(`SELECT count(*)::int n FROM mensajes_chat WHERE destinatario_id = $1 AND es_leido IS NOT TRUE`, [ana.id]))[0].n;
    check('Al leerlos ya no avisa', sinLeer === 0 && !(await avisaA(ana)), `sin leer: ${sinLeer}`);
    await q(`UPDATE mensajes_chat SET es_leido = false WHERE destinatario_id = $1`, [ana.id]);

    // La casilla de Mi perfil
    check('Cambiar el aviso sin sesión → 401', (await api('PUT', '/api/cuenta/avisos', { body: { chatPorCorreo: false } })).status === 401);
    check('Sin decir true o false → 400', (await api('PUT', '/api/cuenta/avisos', { token: ana.token, body: { chatPorCorreo: 'no' } })).status === 400);
    r = await api('PUT', '/api/cuenta/avisos', { token: ana.token, body: { chatPorCorreo: false } });
    check('Apagarlo → 200 y ya no avisa', r.status === 200 && r.data.chatPorCorreo === false && !(await avisaA(ana)), JSON.stringify(r.data));
    r = await api('GET', '/api/cuenta/datos', { token: ana.token });
    check('«Descargar mis datos» incluye la preferencia', r.status === 200 && r.data?.cuenta?.avisosChatPorCorreo === false, JSON.stringify(r.data?.cuenta ?? r.data).slice(0, 200));
    await api('PUT', '/api/cuenta/avisos', { token: ana.token, body: { chatPorCorreo: true } });
    check('Encenderlo → vuelve a avisar', await avisaA(ana));

    await q(`UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1`, [ana.id]);
    check('Una cuenta suspendida no recibe el aviso', !(await avisaA(ana)));
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1`, [ana.id]);
    // Que las demás secciones no hereden estos mensajes viejos
    await q(`UPDATE mensajes_chat SET es_leido = true WHERE destinatario_id = $1`, [ana.id]);
}
