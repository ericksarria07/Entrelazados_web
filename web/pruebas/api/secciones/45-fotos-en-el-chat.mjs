// 44. Fotos en el chat: solo las ven las dos personas (y la administración), nunca por una
// dirección pública; siguen las reglas de un mensaje y se borran al eliminar la cuenta.
import { B, api, check, seccion, q } from '../contexto.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

export default async function correr(ctx) {
    let r;
    seccion('44. Fotos en el chat');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const ana = await crear('chatfoto.ana@prueba.com', 'Emprendedor', 'Taller Foto Ana');
    const beto = await crear('chatfoto.beto@prueba.com', 'Proveedor', 'Curtiembre Foto Beto');
    const carla = await crear('chatfoto.carla@prueba.com', 'Proveedor', 'Curtiembre Foto Carla');
    const mandar = async (de, para, archivo = { datos: PNG, tipo: 'image/png', nombre: 'cuero.png' }, texto) => {
        const fd = new FormData();
        if (para) fd.append('destinatarioId', String(para.id));
        if (texto) fd.append('texto', texto);
        if (archivo) fd.append('foto', new Blob([archivo.datos], { type: archivo.tipo }), archivo.nombre);
        const resp = await fetch(B + '/api/chat/foto', { method: 'POST', headers: de ? { Authorization: 'Bearer ' + de.token } : {}, body: fd });
        return { status: resp.status, data: await resp.json().catch(() => null) };
    };
    const ver = (u, url) => fetch(B + url, u ? { headers: { Authorization: 'Bearer ' + u.token } } : {});
    const mensajes = async (u, otro) => (await api('GET', `/api/chat/mensajes?destinatarioId=${otro.id}`, { token: u.token })).data;

    check('Sin sesión → 401', (await mandar(null, beto)).status === 401);
    check('Sin foto → 400', (await mandar(ana, beto, null)).status === 400);
    r = await mandar(ana, beto, { datos: Buffer.from('<svg onload=alert(1)>'), tipo: 'image/png', nombre: 'x.png' });
    check('Un archivo que no es imagen → 400', r.status === 400, JSON.stringify(r));
    check('A uno mismo → 400', (await mandar(ana, ana)).status === 400);

    r = await mandar(ana, beto, undefined, 'Así es el cuero que busco');
    check('Mandar una foto con texto → 200', r.status === 200, JSON.stringify(r));
    const [m] = (await mensajes(beto, ana)).slice(-1);
    check('El mensaje trae la foto como /api/chat/foto/ID y el texto', /^\/api\/chat\/foto\/\d+$/.test(m?.Foto ?? '') && m.ContenidoTexto === 'Así es el cuero que busco', JSON.stringify(m));
    const guardado = (await q(`SELECT foto_url AS f FROM mensajes_chat WHERE mensaje_id = $1`, [m.MensajeID]))[0].f;
    check('En la base solo queda el pathname privado', /^chat\/[0-9a-f-]{36}\.png$/.test(guardado), guardado);
    check('…que no se sirve en ninguna dirección pública', (await fetch(`${B}/uploads/chat/${guardado.slice(5)}`)).status === 404 && (await fetch(`${B}/uploads/ofertas/${guardado.slice(5)}`)).status === 404);

    r = await ver(beto, m.Foto);
    const bytes = new Uint8Array(await r.arrayBuffer());
    check('Quien la recibió la ve (PNG, caché privada)', r.status === 200 && r.headers.get('content-type') === 'image/png' && /private/.test(r.headers.get('cache-control') ?? '') && bytes[1] === 0x50, `${r.status} ${r.headers.get('cache-control')}`);
    check('Quien la mandó también', (await ver(ana, m.Foto)).status === 200);
    check('Otra persona → 404', (await ver(carla, m.Foto)).status === 404);
    check('Sin sesión → 401', (await ver(null, m.Foto)).status === 401);
    check('La administración sí (para revisar denuncias)', (await ver({ token: ctx.admin.token }, m.Foto)).status === 200);
    check('Un mensaje sin foto → 404', (await ver(beto, '/api/chat/foto/999999999')).status === 404);

    r = await mandar(ana, beto);
    const [soloFoto] = (await mensajes(beto, ana)).slice(-1);
    check('Solo la foto, sin texto → 200', r.status === 200 && soloFoto.ContenidoTexto === '' && !!soloFoto.Foto, JSON.stringify(soloFoto));

    // Bloqueo: tampoco se mandan fotos
    await api('PUT', `/api/bloqueos/${ana.id}`, { token: beto.token });
    r = await mandar(ana, beto);
    check('Con bloqueo no se manda la foto', r.status === 403 && /No puedes hacer esto/.test(r.data?.message), JSON.stringify(r));
    await api('DELETE', `/api/bloqueos/${ana.id}`, { token: beto.token });

    // Denunciar la conversación: la copia lleva el enlace de la foto
    r = await api('POST', '/api/denuncias', { token: beto.token, body: { tipo: 'Conversacion', usuarioId: ana.id, motivo: 'Acoso' } });
    const [den] = await q(`SELECT copia FROM denuncias WHERE denunciante_id = $1 ORDER BY denuncia_id DESC LIMIT 1`, [beto.id]);
    check('La copia de la denuncia lleva la foto', r.status === 201 && den?.copia?.mensajes?.some((x) => x.foto === m.Foto), JSON.stringify(r.data));

    r = await api('GET', '/api/cuenta/datos', { token: ana.token });
    check('«Descargar mis datos» lista sus fotos', (r.data?.mensajes ?? []).some((x) => x.foto === m.Foto));

    // Al eliminar la cuenta se borran sus fotos (el mensaje queda sin foto)
    await q(`DELETE FROM denuncias WHERE denunciante_id = $1`, [beto.id]);
    r = await api('DELETE', '/api/cuenta', { token: ana.token, body: { contrasena: 'Clave123' } });
    const despues = (await q(`SELECT count(*)::int n FROM mensajes_chat WHERE remitente_id = $1 AND foto_url IS NOT NULL`, [ana.id]))[0].n;
    check('Eliminar la cuenta borra las fotos que mandó', r.status === 200 && despues === 0 && (await ver(beto, m.Foto)).status === 404, JSON.stringify(r.data));
}
