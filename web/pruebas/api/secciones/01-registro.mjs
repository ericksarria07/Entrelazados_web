// 1. Registro
// Portada de backend/pruebas/pruebas_api.js (Express + MySQL) a Next.js + Postgres.
// Las llamadas a la API no cambian: el JSON que esperan es el contrato que usan las páginas.
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('1. Registro');
    ctx.reg = (email, rol, extra = {}) => api('POST', '/registro', { body: { nombre: extra.nombre || email.split('@')[0], email, telefono: '88887777', rol, deptoId: 'Managua', password: 'Clave123', terminosVersion: VERSION_LEGAL, ...extra } });
    let r = await ctx.reg('prov1@prueba.com', 'Proveedor', { nombre: 'Curtiembre Uno' });
    check('Registrar proveedor 1 (avisa que falta confirmar el correo)', r.status === 200 && r.data.verificacionPendiente === true && /confirmar tu cuenta/.test(r.data.message), JSON.stringify(r));
    r = await ctx.reg('prov2@prueba.com', 'Proveedor', { nombre: 'Curtiembre Dos' });
    check('Registrar proveedor 2', r.status === 200, JSON.stringify(r));
    r = await ctx.reg('emp1@prueba.com', 'Emprendedor', { nombre: 'Zapatería Uno' });
    check('Registrar emprendedor 1', r.status === 200, JSON.stringify(r));
    r = await ctx.reg('emp2@prueba.com', 'Emprendedor', { nombre: '<img src=x onerror="window.__xss=1">' });
    check('Registrar emprendedor 2 (nombre con HTML malicioso)', r.status === 200, JSON.stringify(r));
    r = await ctx.reg('hacker@prueba.com', 'Administrador');
    check('Registrarse como Administrador → rechazado (400)', r.status === 400, JSON.stringify(r));
    r = await ctx.reg('prov1@prueba.com', 'Proveedor');
    check('Correo duplicado → rechazado', r.status >= 400, JSON.stringify(r));
    r = await ctx.reg('falso@Buzon.Mailinator.com', 'Emprendedor');
    check('Correo temporal → 400 y no crea la cuenta', r.status === 400 && /correo permanente/.test(r.data.message) && (await q(`SELECT 1 FROM usuarios WHERE correo_electronico ILIKE '%mailinator%'`)).length === 0, JSON.stringify(r));
    r = await ctx.reg('corta@prueba.com', 'Proveedor', { password: 'Clave12' });
    check('Contraseña de menos de 8 caracteres → 400', r.status === 400 && /al menos 8/.test(r.data.message), JSON.stringify(r.data));
    r = await ctx.reg('sinaceptar@prueba.com', 'Proveedor', { terminosVersion: undefined });
    check('Sin aceptar los términos → 400', r.status === 400 && /aceptá los términos/.test(r.data.message), JSON.stringify(r));
    r = await ctx.reg('sinaceptar@prueba.com', 'Proveedor', { terminosVersion: '2020-01-01' });
    check('Aceptando una versión vieja → 409', r.status === 409, JSON.stringify(r));
    check('…y ninguna de las dos crea la cuenta', (await q(`SELECT 1 FROM usuarios WHERE correo_electronico = 'sinaceptar@prueba.com'`)).length === 0);
    const [constancia] = await q(`SELECT terminos_version v, terminos_aceptados_en > now() - interval '10 minutes' AS reciente FROM usuarios WHERE correo_electronico = 'prov1@prueba.com'`);
    check('Queda guardado qué versión aceptó y cuándo', constancia.v === VERSION_LEGAL && constancia.reciente === 1, JSON.stringify(constancia));
    r = await api('POST', '/registro', { headers: { Origin: 'https://sitio-malo.example' }, body: { nombre: 'Malo', email: 'csrf@prueba.com', telefono: '88887777', rol: 'Emprendedor', deptoId: 'Managua', password: 'Clave123' } });
    check('Registro enviado desde otro sitio → 403 (proxy.ts también cuida /registro)', r.status === 403, String(r.status));
    const filaP1 = (await q(`SELECT contrasena_hash FROM usuarios WHERE correo_electronico = $1`, ['prov1@prueba.com']))[0];
    check('La contraseña se guarda cifrada con bcrypt', /^\$2[aby]\$/.test(filaP1.ContrasenaHash), filaP1.ContrasenaHash);
}
