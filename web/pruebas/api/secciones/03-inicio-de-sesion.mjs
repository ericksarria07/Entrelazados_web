// 2. Inicio de sesión
// Portada de backend/pruebas/pruebas_api.js (Express + MySQL) a Next.js + Postgres.
// Las llamadas a la API no cambian: el JSON que esperan es el contrato que usan las páginas.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('2. Inicio de sesión');
    const sesiones = {};
    for (const [k, email, pass] of [['p1', 'prov1@prueba.com', 'Clave123'], ['p2', 'prov2@prueba.com', 'Clave123'], ['e1', 'emp1@prueba.com', 'Clave123'], ['e2', 'emp2@prueba.com', 'Clave123'], ['admin', 'admin@prueba.com', 'Admin123!']]) {
        r = await ctx.login(email, pass);
        check(`Login ${email} (sesión en la cookie, no en el cuerpo)`, r.status === 200 && r.data.token && !r.tokenEnCuerpo, JSON.stringify(r));
        sesiones[k] = r.data;
    }
    r = await ctx.login('prov1@prueba.com', 'Incorrecta1');
    check('Contraseña incorrecta → 401', r.status === 401);
    r = await ctx.login('noexiste@prueba.com', 'Clave123');
    check('Correo inexistente → 401 (mismo mensaje, no revela si existe)', r.status === 401 && r.data.message === 'Correo o contraseña incorrectos.');
    r = await ctx.login('antiguo@prueba.com', 'clave_vieja');
    check('Usuario antiguo (anterior a confirmar el correo) puede entrar', r.status === 200, JSON.stringify(r));
    // Una contraseña guardada sin cifrar ya no sirve: el login solo acepta hashes bcrypt
    r = await ctx.login('plano@prueba.com', 'clave_plana');
    check('Contraseña guardada en texto plano → 401 (mismo mensaje)', r.status === 401 && r.data.message === 'Correo o contraseña incorrectos.', JSON.stringify(r));
    const [plano] = await q(`SELECT contrasena_hash FROM usuarios WHERE correo_electronico = $1`, ['plano@prueba.com']);
    check('…y no se toca lo guardado', plano.ContrasenaHash === 'clave_plana');
    // Se borra para no cambiar los totales que cuentan las secciones siguientes (panel, estadísticas)
    await q(`DELETE FROM usuarios WHERE correo_electronico = 'plano@prueba.com'`);
    ({ p1: ctx.p1, p2: ctx.p2, e1: ctx.e1, e2: ctx.e2, admin: ctx.admin } = sesiones);

    // Para los administradores la verificación en dos pasos es obligatoria (lib/sesion.ts)
    r = await api('GET', '/api/admin/metricas', { token: ctx.admin.token });
    check('Admin sin verificación en dos pasos: entra, pero sin permisos de administrador (403 dosPasosPendiente)', r.status === 403 && r.data.dosPasosPendiente === true, JSON.stringify(r));
    r = await api('GET', '/api/sesion', { token: ctx.admin.token });
    check('…/api/sesion lo dice sin esAdmin', r.status === 200 && r.data.esAdmin === false, JSON.stringify(r.data));
    r = await api('POST', '/api/ofertas', { token: ctx.admin.token, body: {} });
    check('…tampoco puede usar los permisos de otros roles (publicar)', r.status === 403 && r.data.dosPasosPendiente === true, JSON.stringify(r));
    // Las demás secciones usan este token: se activa en la base (la sección 45 prueba activarla por la API)
    await q(`UPDATE usuarios SET dos_pasos_metodo = 'app', dos_pasos_secreto = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP' WHERE usuario_id = $1`, [ctx.admin.id]);
    r = await api('GET', '/api/admin/metricas', { token: ctx.admin.token });
    check('…al activarla tiene sus permisos con la misma sesión', r.status === 200, JSON.stringify(r));
}
