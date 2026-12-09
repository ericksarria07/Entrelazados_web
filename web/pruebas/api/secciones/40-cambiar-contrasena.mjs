// 39. Cambiar la contraseña desde Mi perfil
import { api, check, cookieSesion, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('39. Cambiar la contraseña');
    const correo = 'clave.nueva@prueba.com';
    await ctx.reg(correo, 'Emprendedor', { nombre: 'Taller Clave' });
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
    const otra = (await ctx.login(correo, 'Clave123')).data.token; // otro dispositivo
    const esta = (await ctx.login(correo, 'Clave123')).data.token;
    const cambiar = (body, token = esta) => api('PUT', '/api/cuenta/contrasena', { token, body });

    check('Sin sesión → 401', (await cambiar({ actual: 'Clave123', nueva: 'Otra-Clave9' }, null)).status === 401);
    r = await cambiar({ nueva: 'Otra-Clave9' });
    check('Sin la actual → 400 en su campo', r.status === 400 && r.data.campo === 'actual', JSON.stringify(r));
    r = await cambiar({ actual: 'Clave123', nueva: 'corta' });
    check('Nueva de menos de 8 caracteres → 400 en su campo', r.status === 400 && r.data.campo === 'nueva', JSON.stringify(r));
    r = await cambiar({ actual: 'Clave123', nueva: 'ñ'.repeat(40) });
    check('Nueva de más de 72 bytes → 400', r.status === 400 && r.data.campo === 'nueva', JSON.stringify(r));
    r = await cambiar({ actual: 'Clave123', nueva: 'Clave123' });
    check('Igual a la actual → 400', r.status === 400 && /igual/.test(r.data.message), JSON.stringify(r));
    r = await cambiar({ actual: 'equivocada', nueva: 'Otra-Clave9' });
    check('Actual equivocada → 403 y la sesión sigue', r.status === 403 && r.data.campo === 'actual' && (await api('GET', '/api/sesion', { token: esta })).status === 200, JSON.stringify(r));

    r = await cambiar({ actual: 'Clave123', nueva: 'Otra-Clave9' });
    const nueva = cookieSesion(r.setCookie);
    check('Cambiarla → 200 con una cookie de sesión nueva', r.status === 200 && !!nueva?.valor && nueva.atributos.includes('httponly') && r.data.sesion?.vence > 0, JSON.stringify(r.data));
    check('…esta sesión sigue con la cookie nueva', (await api('GET', '/api/sesion', { token: nueva.valor })).status === 200);
    check('…y las demás se cerraron', (await api('GET', '/api/sesion', { token: otra })).status === 401 && (await api('GET', '/api/sesion', { token: esta })).status === 401);
    check('Ya no entra con la anterior y sí con la nueva', (await ctx.login(correo, 'Clave123')).status === 401 && (await ctx.login(correo, 'Otra-Clave9')).status === 200);

    for (let i = 0; i < 4; i++) await cambiar({ actual: 'mala' + i, nueva: 'Tercera-Clave9' }, nueva.valor);
    r = await cambiar({ actual: 'Otra-Clave9', nueva: 'Tercera-Clave9' }, nueva.valor);
    check('Tras 5 contraseñas equivocadas → 429, aunque la sexta sea la buena', r.status === 429, JSON.stringify(r));
}
