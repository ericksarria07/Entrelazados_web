// 47. Verificación con documentos (lib/verificacion.ts): el proveedor manda su cédula o RUC y una
// selfie; la administración las ve por una ruta con sesión y aprueba o rechaza con motivo. Las
// fotos son privadas y se borran al mandar otras, 30 días después de revisarlas y al eliminar la cuenta.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { B, api, check, seccion, q } from '../contexto.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
// Sin UPLOADS_DIR, el servidor de pruebas guarda en disco en la carpeta temporal (lib/fotos.ts)
const enDisco = (pathname) => fs.existsSync(path.join(os.tmpdir(), 'entrelazados-uploads', pathname));

export default async function correr(ctx) {
    let r;
    seccion('47. Verificación con documentos');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('verif.prov@prueba.com', 'Proveedor', 'Curtiembre Verificable');
    const empr = await crear('verif.empr@prueba.com', 'Emprendedor', 'Taller Sin Verificar');
    const admin = { token: ctx.admin.token };
    const mandar = async (u, archivos = [PNG, PNG]) => {
        const fd = new FormData();
        archivos.forEach((datos, i) => fd.append('documento', new Blob([datos], { type: 'image/png' }), `doc${i}.png`));
        const resp = await fetch(B + '/api/cuenta/verificacion', { method: 'POST', headers: u ? { Authorization: 'Bearer ' + u.token } : {}, body: fd });
        return { status: resp.status, data: await resp.json().catch(() => null) };
    };
    const estado = async (u) => (await api('GET', '/api/cuenta/verificacion', { token: u.token })).data;
    const foto = (u, tipo, id = prov.id) => fetch(`${B}/api/admin/verificaciones/${id}/foto/${tipo}`, u ? { headers: { Authorization: 'Bearer ' + u.token } } : {});
    const revisar = (body, id = prov.id) => api('PUT', `/api/admin/verificaciones/${id}`, { token: admin.token, body });
    const rutas = async () => (await q(`SELECT foto_identidad_url AS i, foto_selfie_url AS s FROM verificaciones_antifraude WHERE usuario_id = $1`, [prov.id]))[0] ?? {};
    const limpiarLimite = () => q(`DELETE FROM limites_uso WHERE clave LIKE 'verificacion:%'`);

    // ---------- Quién puede
    check('Sin sesión → 401', (await mandar(null)).status === 401);
    r = await api('GET', '/api/cuenta/verificacion', { token: empr.token });
    check('Un emprendedor → 403', r.status === 403, JSON.stringify(r));
    check('…y tampoco manda documentos', (await mandar(empr)).status === 403);
    r = await estado(prov);
    check('Proveedor nuevo: «sin-enviar»', r.estado === 'sin-enviar' && r.motivo === null, JSON.stringify(r));

    // ---------- Enviar
    check('Una sola foto → 400', (await mandar(prov, [PNG])).status === 400);
    r = await mandar(prov, [PNG, Buffer.from('<svg onload=alert(1)>')]);
    check('Un archivo que no es imagen → 400', r.status === 400, JSON.stringify(r));
    r = await mandar(prov);
    check('Mandar las dos fotos → 200 y queda «en-revision»', r.status === 200 && r.data.estado === 'en-revision' && !!r.data.enviada, JSON.stringify(r));
    const primeras = await rutas();
    check('En la base quedan dos pathnames privados de verificacion/', /^verificacion\/[0-9a-f-]{36}\.png$/.test(primeras.i) && /^verificacion\/[0-9a-f-]{36}\.png$/.test(primeras.s) && primeras.i !== primeras.s, JSON.stringify(primeras));
    check('…que no se sirven en ninguna dirección pública', (await fetch(`${B}/uploads/verificacion/${primeras.i.slice(13)}`)).status === 404 && (await fetch(`${B}/uploads/ofertas/${primeras.i.slice(13)}`)).status === 404);
    const [aviso] = await q(`SELECT n.enlace FROM notificaciones n JOIN usuarios u ON u.usuario_id = n.usuario_id WHERE n.tipo = 'VerificacionSolicitada' AND n.referencia_id = $1 AND lower(u.tipo_rol) IN ('administrador', 'admin') LIMIT 1`, [prov.id]);
    check('La administración recibe un aviso que lleva a /admin#verificaciones', aviso?.Enlace === '/admin#verificaciones', JSON.stringify(aviso));
    r = await mandar(prov);
    check('Mandar otra vez mientras se revisa → 409', r.status === 409, JSON.stringify(r));

    // ---------- Panel
    r = await api('GET', '/api/admin/verificaciones?estado=pendientes&pagina=1', { token: admin.token });
    const fila = r.data?.datos?.find((v) => v.usuarioId === prov.id);
    check('El panel la lista en pendientes, con nombre y fotos', r.status === 200 && r.data.pendientes >= 1 && fila?.nombre === 'Curtiembre Verificable' && fila.tieneFotos && fila.estado === 'en-revision', JSON.stringify(fila));
    check('Un proveedor no ve el panel → 403', (await api('GET', '/api/admin/verificaciones', { token: prov.token })).status === 403);
    r = await foto(admin, 'identidad');
    const bytes = new Uint8Array(await r.arrayBuffer());
    check('La administración ve la foto (PNG, sin caché)', r.status === 200 && r.headers.get('content-type') === 'image/png' && /no-store/.test(r.headers.get('cache-control') ?? '') && bytes[1] === 0x50, `${r.status} ${r.headers.get('cache-control')}`);
    check('…y la selfie', (await foto(admin, 'selfie')).status === 200);
    check('El propio proveedor no la pide por esa ruta → 403', (await foto(prov, 'identidad')).status === 403);
    check('Sin sesión → 401', (await foto(null, 'identidad')).status === 401);
    check('Un tipo que no existe → 404', (await foto(admin, 'pasaporte')).status === 404);

    // ---------- Rechazar
    r = await revisar({ aprobar: false });
    check('Rechazar sin motivo → 400', r.status === 400 && r.data.campo === 'motivo', JSON.stringify(r));
    check('Sin decir qué hacer → 400', (await revisar({})).status === 400);
    r = await revisar({ aprobar: false, motivo: 'La foto de la cédula está borrosa.' });
    check('Rechazar con motivo → 200', r.status === 200 && r.data.estado === 'rechazado', JSON.stringify(r));
    r = await estado(prov);
    check('El proveedor ve «rechazado» y el motivo', r.estado === 'rechazado' && r.motivo === 'La foto de la cédula está borrosa.', JSON.stringify(r));
    const [avisoProv] = await q(`SELECT titulo, mensaje, enlace FROM notificaciones WHERE usuario_id = $1 AND tipo = 'VerificacionRevisada' ORDER BY notificacion_id DESC LIMIT 1`, [prov.id]);
    check('…y un aviso con el motivo que lleva a /perfil#verificacion', /borrosa/.test(avisoProv?.Mensaje ?? '') && avisoProv.Enlace === '/perfil#verificacion', JSON.stringify(avisoProv));
    check('Revisar otra vez la misma → 409', (await revisar({ aprobar: true })).status === 409);

    // ---------- Mandar otra vez: las fotos viejas se borran
    await limpiarLimite();
    r = await mandar(prov);
    const segundas = await rutas();
    check('Después de un rechazo puede mandar otra vez', r.status === 200 && r.data.estado === 'en-revision' && r.data.motivo === null, JSON.stringify(r));
    check('…las fotos nuevas reemplazan a las viejas, que se borran', segundas.i !== primeras.i && enDisco(segundas.i) && !enDisco(primeras.i) && !enDisco(primeras.s));

    // ---------- Aprobar
    r = await revisar({ aprobar: true });
    check('Aprobar → 200', r.status === 200 && r.data.estado === 'verificado', JSON.stringify(r));
    check('El proveedor queda «verificado»', (await estado(prov)).estado === 'verificado');
    check('Ya verificado no manda documentos → 409', (await mandar(prov)).status === 409);
    r = await api('GET', '/api/admin/verificaciones?estado=revisadas&pagina=1', { token: admin.token });
    check('En «revisadas» con fecha y quién la revisó', r.data?.datos?.some((v) => v.usuarioId === prov.id && v.revisada && v.revisor), JSON.stringify(r.data?.datos?.[0]));

    // ---------- Descargar mis datos: el estado, no las fotos
    r = await api('GET', '/api/cuenta/datos', { token: prov.token });
    const v = r.data?.verificacion;
    check('«Descargar mis datos» trae el estado y no las direcciones de las fotos', v?.estado === 'Verificado' && v.guardamosFotoIdentidad === true && !JSON.stringify(r.data).includes(segundas.i), JSON.stringify(v));

    // ---------- Limpieza: 30 días después de revisarla
    const cron = () => fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    r = await cron();
    check('El cron no borra las fotos recién revisadas', enDisco(segundas.i) && !!(await rutas()).i, JSON.stringify(r));
    await q(`UPDATE verificaciones_antifraude SET revisada_en = now() - interval '31 days' WHERE usuario_id = $1`, [prov.id]);
    r = await cron();
    check('…y sí las de hace más de 30 días (la insignia se queda)', r.documentosBorrados >= 1 && !enDisco(segundas.i) && !enDisco(segundas.s) && !(await rutas()).i && (await estado(prov)).estado === 'verificado', JSON.stringify(r));
    check('Sin fotos, la ruta del panel responde 404', (await foto(admin, 'identidad')).status === 404);

    // ---------- La insignia manual: quitarla deja «sin-enviar»
    r = await api('PUT', `/api/admin/usuarios/${prov.id}/verificacion`, { token: admin.token, body: { verificado: false } });
    check('Quitar la insignia a mano → «sin-enviar»', r.status === 200 && (await estado(prov)).estado === 'sin-enviar', JSON.stringify(r));

    // ---------- Eliminar la cuenta borra las fotos
    await limpiarLimite();
    await mandar(prov);
    const ultimas = await rutas();
    r = await api('DELETE', '/api/cuenta', { token: prov.token, body: { contrasena: 'Clave123' } });
    check('Eliminar la cuenta borra los documentos', r.status === 200 && enDisco(ultimas.i) === false && enDisco(ultimas.s) === false, JSON.stringify(r.data));
    r = await api('GET', '/api/admin/verificaciones?estado=pendientes&pagina=1', { token: admin.token });
    check('…y ya no aparece en el panel', !r.data?.datos?.some((x) => x.usuarioId === prov.id));
}
