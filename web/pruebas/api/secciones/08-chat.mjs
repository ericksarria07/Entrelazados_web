// 7. Chat
// Portada de backend/pruebas/pruebas_api.js (Express + MySQL) a Next.js + Postgres.
// Las llamadas a la API no cambian: el JSON que esperan es el contrato que usan las páginas.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('7. Chat');
    r = await api('GET', '/api/chat/contactos');
    check('Contactos sin sesión → 401', r.status === 401);
    r = await api('GET', '/api/chat/contactos', { token: ctx.e1.token });
    check('Contactos: solo con quienes ya hubo mensajes (todavía nadie)', r.status === 200 && r.data.length === 0, JSON.stringify(r.data));
    const [{ nombre }] = await q(`SELECT nombre_razon_social AS nombre FROM perfiles_usuarios WHERE usuario_id = $1`, [ctx.p1.id]);
    const buscar = (texto, token = ctx.e1.token) => api('GET', `/api/chat/contactos?q=${encodeURIComponent(texto)}`, { token });
    r = await buscar(nombre.toUpperCase());
    check('…pero el buscador encuentra a alguien nuevo por su nombre, sin importar mayúsculas', r.status === 200 && r.data.some(c => c.UsuarioID === ctx.p1.id && c.NoLeidos === 0 && c.UltimoMensaje === null), JSON.stringify(r.data));
    r = await buscar(nombre, ctx.p1.token);
    check('…y nunca a uno mismo', r.status === 200 && !r.data.some(c => c.UsuarioID === ctx.p1.id), JSON.stringify(r.data));
    r = await buscar(nombre[0]);
    check('…con una sola letra no busca, y % no es un comodín', r.data.length === 0 && (await buscar('%%')).data.length === 0);
    await q(`UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1`, [ctx.p1.id]);
    r = await buscar(nombre);
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1`, [ctx.p1.id]);
    check('…ni a una cuenta suspendida', r.status === 200 && !r.data.some(c => c.UsuarioID === ctx.p1.id), JSON.stringify(r.data));
    r = await api('GET', `/api/chat/contactos?id=${ctx.p1.id}`, { token: ctx.e1.token });
    check('?id= da a esa persona aunque no hayan hablado', r.status === 200 && r.data.length === 1 && r.data[0].UsuarioID === ctx.p1.id, JSON.stringify(r.data));
    for (const id of ['abc', '999999', '99999999999', ctx.e1.id]) {
        r = await api('GET', `/api/chat/contactos?id=${id}`, { token: ctx.e1.token });
        check(`…y nada con id=${id === ctx.e1.id ? 'uno mismo' : id}`, r.status === 200 && r.data.length === 0, JSON.stringify(r));
    }
    r = await api('POST', '/api/chat/enviar', { token: ctx.e1.token, body: { remitenteId: ctx.p2.id, destinatarioId: ctx.p1.id, texto: 'Hola, ¿tiene cuero en stock?' } });
    check('Emprendedor 1 escribe a proveedor 1 (con remitenteId falso)', r.status === 200);
    const msg = (await q(`SELECT remitente_id FROM mensajes_chat ORDER BY mensaje_id DESC LIMIT 1`))[0];
    check('El mensaje quedó a nombre del emprendedor 1', msg.RemitenteID === ctx.e1.id);
    await api('POST', '/api/chat/enviar', { token: ctx.e2.token, body: { destinatarioId: ctx.p1.id, texto: '<img src=x onerror="window.__xss=1">' } });
    r = await api('GET', `/api/chat/mensajes?remitenteId=${ctx.e1.id}&destinatarioId=${ctx.p1.id}`, { token: ctx.p2.token });
    check('Proveedor 2 NO puede leer la conversación emprendedor 1 ↔ proveedor 1', r.status === 200 && r.data.length === 0, JSON.stringify(r.data));
    r = await api('GET', `/api/chat/mensajes?destinatarioId=${ctx.e1.id}`, { token: ctx.p1.token });
    check('Proveedor 1 sí ve su conversación con emprendedor 1', r.status === 200 && r.data.length === 1);
    r = await api('POST', '/api/chat/enviar', { token: ctx.e1.token, body: { destinatarioId: ctx.e1.id, texto: 'yo' } });
    check('Enviarse mensajes a sí mismo → 400', r.status === 400);
    r = await api('POST', '/api/chat/enviar', { token: ctx.e1.token, body: { destinatarioId: ctx.p1.id, texto: 'x'.repeat(2001) } });
    check('Mensaje de más de 2000 caracteres → 400', r.status === 400);
    r = await api('GET', '/api/chat/contactos', { token: ctx.e1.token });
    check('Después de escribirle, el proveedor 1 sale en los contactos (y nadie más)', r.data.length === 1 && r.data[0].UsuarioID === ctx.p1.id, JSON.stringify(r.data));
    r = await api('GET', '/api/chat/contactos', { token: ctx.p1.token });
    check('…y al proveedor 1 le salen quienes le escribieron', [ctx.e1.id, ctx.e2.id].every(id => r.data.some(c => c.UsuarioID === id)), JSON.stringify(r.data));

    // Por páginas: 120 mensajes alternados entre el proveedor 2 y el emprendedor 2
    const largos = (await q(
        `INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto)
         SELECT CASE WHEN n % 3 = 0 THEN $1::int ELSE $2::int END, CASE WHEN n % 3 = 0 THEN $2::int ELSE $1::int END, 'mensaje ' || n
         FROM generate_series(1, 120) n ORDER BY n RETURNING mensaje_id AS id`, [ctx.p2.id, ctx.e2.id])).filas.map(m => m.id ?? m.MensajeID);
    const pagina = (token, otro, antes) => api('GET', `/api/chat/mensajes?destinatarioId=${otro}${antes === undefined ? '' : `&antes=${antes}`}`, { token });
    const sinLeer = async () => (await q(`SELECT count(*)::int AS n FROM mensajes_chat WHERE mensaje_id = ANY($1) AND destinatario_id = $2 AND es_leido = false`, [largos, ctx.p2.id]))[0].n;
    const antesDeLeer = await sinLeer();
    const media = await pagina(ctx.p2.token, ctx.e2.id, largos[70]);
    check('Pedir mensajes anteriores no marca nada como leído', media.data.length === 50 && antesDeLeer === 80 && (await sinLeer()) === 80, `${antesDeLeer} → ${await sinLeer()}`);
    const p1 = await pagina(ctx.p2.token, ctx.e2.id);
    check('Abrir la conversación trae los últimos 50 y la marca leída', p1.data.length === 50 && p1.data[49].ContenidoTexto === 'mensaje 120' && (await sinLeer()) === 0);
    const p2 = await pagina(ctx.p2.token, ctx.e2.id, p1.data[0].MensajeID);
    const p3 = await pagina(ctx.p2.token, ctx.e2.id, p2.data[0].MensajeID);
    const textos = [...p3.data, ...p2.data, ...p1.data].map(m => m.ContenidoTexto);
    check('120 mensajes en páginas de 50, 50 y 20, en orden, sin repetidos ni huecos', p2.data.length === 50 && p3.data.length === 20 && textos.every((t, i) => t === `mensaje ${i + 1}`), JSON.stringify([p2.data.length, p3.data.length]));
    r = await pagina(ctx.p2.token, ctx.e2.id, p3.data[0].MensajeID);
    check('…y antes del primero no hay nada', r.status === 200 && r.data.length === 0);
    r = await pagina(ctx.e1.token, ctx.e2.id, largos[119]);
    check('Otra persona no lee esas páginas', r.status === 200 && r.data.length === 0, JSON.stringify(r.data));
    const malos = await Promise.all(['abc', '0', '', '99999999999'].map(v => pagina(ctx.p2.token, ctx.e2.id, v)));
    check('"antes" inválido → 400', malos.every(x => x.status === 400), malos.map(x => x.status).join());
    await q(`DELETE FROM mensajes_chat WHERE mensaje_id = ANY($1)`, [largos]);
}
