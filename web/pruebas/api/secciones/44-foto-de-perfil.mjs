// 43. Foto de perfil: subirla, cambiarla (se borra la anterior), quitarla, verla en el perfil
// público y en el chat, y que se borre al eliminar la cuenta.
import { B, api, check, seccion, q } from '../contexto.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const WEBP = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');

export default async function correr(ctx) {
    let r;
    seccion('43. Foto de perfil');
    const correo = 'foto.perfil@prueba.com';
    await ctx.reg(correo, 'Proveedor', { nombre: 'Curtiembre Con Foto' });
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
    const { data } = await ctx.login(correo, 'Clave123');
    const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
    const subir = async (token, archivos) => {
        const fd = new FormData();
        for (const a of archivos) fd.append('foto', new Blob([a.datos], { type: a.tipo }), a.nombre);
        const resp = await fetch(B + '/api/cuenta/foto', { method: 'PUT', headers: token ? { Authorization: 'Bearer ' + token } : {}, body: fd });
        return { status: resp.status, data: await resp.json().catch(() => null) };
    };
    const enBase = async () => (await q(`SELECT foto_perfil_url AS f FROM perfiles_usuarios WHERE usuario_id = $1`, [id]))[0].f;
    const existe = async (url) => (await fetch(B + url)).status === 200;

    check('Sin sesión → 401', (await subir(null, [{ datos: PNG, tipo: 'image/png', nombre: 'a.png' }])).status === 401);
    r = await subir(data.token, []);
    check('Sin archivo → 400', r.status === 400 && /Elige una foto/.test(r.data?.message), JSON.stringify(r));
    r = await subir(data.token, [{ datos: Buffer.from('<script>alert(1)</script>'), tipo: 'image/png', nombre: 'falsa.png' }]);
    check('Texto disfrazado de PNG → 400 y no cambia nada', r.status === 400 && (await enBase()) === null, JSON.stringify(r));

    r = await subir(data.token, [{ datos: PNG, tipo: 'image/png', nombre: 'yo.png' }]);
    const primera = r.data?.foto;
    check('Subir una PNG → 200 con su dirección en /uploads/perfiles/', r.status === 200 && /^\/uploads\/perfiles\/[0-9a-f-]{36}\.png$/.test(primera) && (await enBase()) === primera, JSON.stringify(r));
    check('…y se puede ver', await existe(primera));

    r = await subir(data.token, [{ datos: WEBP, tipo: 'image/webp', nombre: 'yo.webp' }]);
    const segunda = r.data?.foto;
    check('Cambiarla por una WebP → 200 y la anterior se borra', r.status === 200 && segunda !== primera && (await enBase()) === segunda && !(await existe(primera)) && (await existe(segunda)), JSON.stringify(r));

    const html = await (await fetch(`${B}/perfil-publico?id=${id}`)).text();
    check('El perfil público la muestra y la usa al compartir', html.includes(segunda.replace(/\//g, '%2F')) || html.includes(segunda));
    check('…y sale como og:image', new RegExp(`<meta property="og:image" content="[^"]*${segunda.replace(/[.]/g, '\\.')}"`).test(html));

    await api('POST', '/api/chat/enviar', { token: data.token, body: { destinatarioId: ctx.e1.id, texto: 'Hola, tengo cuero' } });
    r = await api('GET', '/api/chat/contactos', { token: ctx.e1.token });
    const contacto = (Array.isArray(r.data) ? r.data : []).find((c) => c.UsuarioID === id);
    check('El chat de la otra persona trae su foto', contacto?.FotoPerfilURL === segunda, JSON.stringify(contacto));

    r = await api('DELETE', '/api/cuenta/foto', { token: data.token });
    check('Quitarla → 200, la base queda vacía y el archivo se borra', r.status === 200 && (await enBase()) === null && !(await existe(segunda)), JSON.stringify(r));
    check('Quitarla otra vez no falla', (await api('DELETE', '/api/cuenta/foto', { token: data.token })).status === 200);

    // Al eliminar la cuenta se borra el archivo
    const tercera = (await subir(data.token, [{ datos: PNG, tipo: 'image/png', nombre: 'otra.png' }])).data?.foto;
    r = await api('DELETE', '/api/cuenta', { token: data.token, body: { contrasena: 'Clave123' } });
    check('Eliminar la cuenta borra su foto de perfil', r.status === 200 && !(await existe(tercera)) && (await enBase()) === null, JSON.stringify(r));
}
