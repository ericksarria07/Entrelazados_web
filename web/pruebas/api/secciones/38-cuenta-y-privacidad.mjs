// 37. Descargar mis datos y eliminar mi cuenta
import { B, api, check, seccion, q } from '../contexto.mjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';

export default async function correr(ctx) {
    let r;
    seccion('37. Cuenta y privacidad');
    const crear = async (correo, rol, nombre, extra = {}) => {
        await ctx.reg(correo, rol, { nombre, ...extra });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token, nombre, correo };
    };
    const eliminar = (u, contrasena = 'Clave123') => api('DELETE', '/api/cuenta', { token: u?.token, body: { contrasena } });
    const contar = async (sql, ...p) => (await q(`SELECT count(*)::int n FROM ${sql}`, p))[0].n;
    const fila = async (u) => (await q(`SELECT correo_electronico c, eliminada_en e, estado_cuenta s FROM usuarios WHERE usuario_id = $1`, [u.id]))[0];

    const prov = await crear('cuenta.prov@prueba.com', 'Proveedor', 'Curtiembre Adiós', { numeroRuc: 'J0319999999999', telefono: '87654321' });
    const ana = await crear('cuenta.ana@prueba.com', 'Emprendedor', 'Taller Anastasia', { nombreMarca: 'Marca Anastasia' });
    const beto = await crear('cuenta.beto@prueba.com', 'Emprendedor', 'Taller Queda');
    const publicar = async (titulo, extra = {}) => (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 100, unidad: 'par', categoriaId: 1, ...extra } })).data.ofertaId;
    const subastaDe = async (id) => (await q(`SELECT subasta_id FROM subastas WHERE oferta_id = $1`, [id]))[0].SubastaID;
    const pujar = (u, subastaId, montoPuja) => api('POST', '/api/pujas', { token: u.token, body: { subastaId, montoPuja } });

    const directa = await publicar('Suela de despedida', { subasta: false });
    const ofertaSubasta = await publicar('Cuero de despedida');
    const subasta = await subastaDe(ofertaSubasta);
    const { tratoId } = (await api('POST', `/api/ofertas/${directa}/compra`, { token: ana.token, body: { cantidad: 2 } })).data;
    await api('POST', '/api/chat/enviar', { token: ana.token, body: { destinatarioId: prov.id, texto: 'Hola, soy yo' } });
    await api('POST', `/api/favoritos/${directa}`, { token: ana.token });
    await q(`UPDATE perfiles_usuarios SET latitud = 12.4321, longitud = -86.8765 WHERE usuario_id = $1`, [ana.id]);
    await q(`INSERT INTO rutas_calculadas (origen, destino, metros, segundos) VALUES ('12.4321,-86.8765', '12.1000,-86.2000', 1, 1) RETURNING metros`);

    // ------------------------------------------------ aceptar los términos con una cuenta anterior
    const aceptar = (version, u = beto) => api('POST', '/api/cuenta/terminos', { token: u?.token, body: { version } });
    const constancia = async () => (await q(`SELECT terminos_version v, terminos_aceptados_en::text f FROM usuarios WHERE usuario_id = $1`, [beto.id]))[0];
    const pagina = async () => (await fetch(B + '/perfil', { headers: { Cookie: 'sesion=' + beto.token } })).text();
    await q(`UPDATE usuarios SET terminos_version = NULL, terminos_aceptados_en = NULL WHERE usuario_id = $1`, [beto.id]);
    check('Cuenta sin aceptar: la página con sesión pide aceptar', (await pagina()).includes('id="form-aceptar-terminos"'));
    check('Aceptar sin sesión → 401', (await aceptar(VERSION_LEGAL, null)).status === 401);
    check('Sin versión → 400', (await aceptar(undefined)).status === 400);
    check('Con una versión que no es la vigente → 409 y no guarda nada', (await aceptar('2020-01-01')).status === 409 && (await constancia()).v === null);
    r = await aceptar(VERSION_LEGAL);
    const primera = await constancia();
    check('Aceptar guarda la versión y la fecha', r.status === 200 && primera.v === VERSION_LEGAL && !!primera.f, JSON.stringify(primera));
    await aceptar(VERSION_LEGAL);
    check('Repetirlo no cambia la fecha', (await constancia()).f === primera.f);
    check('…y la página ya no lo pide', !(await pagina()).includes('id="form-aceptar-terminos"'));

    // ------------------------------------------------ descargar mis datos
    check('Descargar sin sesión → 401', (await api('GET', '/api/cuenta/datos')).status === 401);
    const descarga = await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + ana.token } });
    const texto = await descarga.text();
    const datos = JSON.parse(texto);
    check('Baja como archivo y no se guarda en caché', /attachment/.test(descarga.headers.get('content-disposition')) && descarga.headers.get('cache-control') === 'no-store');
    check('…con mi cuenta, negocio, tratos, mensajes y favoritos', datos.cuenta.correo === ana.correo && datos.cuenta.latitud === 12.4321 && datos.emprendedor.marca === 'Marca Anastasia' && datos.tratos[0].otraPersona === prov.nombre && datos.mensajes.some((m) => m.texto === 'Hola, soy yo' && m.tipo === 'enviado') && datos.favoritos.length === 1, texto.slice(0, 600));
    check('…sin contraseña ni datos de contacto de otras personas', !/\$2[aby]\$|contrasena|token/i.test(texto) && !texto.includes(prov.correo) && !texto.includes('87654321') && !texto.includes('J0319999999999'));
    for (let i = 0; i < 4; i++) await api('GET', '/api/cuenta/datos', { token: ana.token });
    check('La sexta descarga en una hora → 429', (await api('GET', '/api/cuenta/datos', { token: ana.token })).status === 429);

    // ------------------------------------------------ cuándo no se puede eliminar
    check('Eliminar sin sesión → 401', (await eliminar(null)).status === 401);
    check('Sin contraseña → 400', (await eliminar(ana, '')).status === 400);
    r = await eliminar(ana, 'otra-clave');
    check('Contraseña equivocada → 403 (la sesión sigue)', r.status === 403 && r.data.campo === 'contrasena' && (await api('GET', '/api/sesion', { token: ana.token })).status === 200, JSON.stringify(r));
    check('El administrador no se elimina desde aquí → 403', (await eliminar(ctx.admin, 'Admin123!')).status === 403);
    r = await eliminar(ana);
    check('Con un trato abierto → 409 (a quien compra)', r.status === 409 && r.data.tratos === 1 && /1 trato abierto/.test(r.data.message), JSON.stringify(r));
    check('…y también a quien vende', (await eliminar(prov)).data.tratos === 1);
    await api('PUT', `/api/tratos/${tratoId}/estado`, { token: prov.token, body: { estado: 'EnProceso' } });
    await api('PUT', `/api/tratos/${tratoId}/estado`, { token: ana.token, body: { estado: 'Completado' } });
    await api('PUT', `/api/tratos/${tratoId}/estado`, { token: prov.token, body: { estado: 'Completado' } }); // lo confirma la otra parte
    await api('POST', `/api/tratos/${tratoId}/calificacion`, { token: ana.token, body: { puntuacion: 4, comentario: 'Buen cuero' } });
    await pujar(ana, subasta, 150);
    r = await eliminar(ana);
    check('Si va ganando una subasta → 409', r.status === 409 && r.data.subastasGanando === 1 && r.data.tratos === 0, JSON.stringify(r));
    r = await eliminar(prov);
    check('Si su subasta tiene pujas → 409', r.status === 409 && r.data.subastasConPujas === 1, JSON.stringify(r));
    check('…y nada de eso borró algo', (await fila(ana)).e === null && (await fila(prov)).e === null && (await contar('ofertas WHERE proveedor_id = $1', prov.id)) === 2);
    await pujar(beto, subasta, 200);

    // ------------------------------------------------ eliminar a quien compra
    const antes = (await api('GET', '/api/estadisticas')).data.emprendedores;
    r = await eliminar(ana);
    check('Cuando ya no va ganando, se elimina', r.status === 200 && /sesion=;/.test(String(r.setCookie)), JSON.stringify(r));
    check('La sesión abierta deja de servir → 401', (await api('GET', '/api/sesion', { token: ana.token })).status === 401);
    check('…y ya no se puede entrar con ese correo', (await ctx.login(ana.correo, 'Clave123')).status === 401);
    // Se busca en TODAS las tablas, así una columna nueva con datos personales no se escapa
    const tablas = (await q(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`)).map((x) => x.t);
    const rastros = async (...textos) => {
        const donde = [];
        for (const t of tablas) for (const x of textos) if (await contar(`"${t}" f WHERE f::text ILIKE '%' || $1 || '%'`, x)) donde.push(`${t}: ${x}`);
        return donde;
    };
    const deAna = await rastros(ana.correo, 'Anastasia', '12.4321');
    check('No queda su nombre, correo, marca ni ubicación en ninguna tabla', deAna.length === 0, JSON.stringify(deAna));
    check('Se fue su puja de la subasta abierta; la de la otra persona sigue', (await contar('pujas WHERE subasta_id = $1', subasta)) === 1);
    check('Los contadores ya no la cuentan', (await api('GET', '/api/estadisticas')).data.emprendedores === antes - 1);
    r = await api('GET', `/api/tratos/${tratoId}/comprobante`, { token: prov.token });
    check('La otra persona conserva su trato, a nombre de «Cuenta eliminada»', r.status === 200 && r.data.monto === 200 && r.data.comprador?.nombre === 'Cuenta eliminada' && r.data.comprador.correo === null && r.data.comprador.telefono === null, JSON.stringify(r.data));
    r = await api('GET', `/api/usuarios/${prov.id}/reputacion`, { token: prov.token });
    check('…su calificación', r.data.total === 1 && r.data.ultimas[0].autor === 'Cuenta eliminada' && r.data.ultimas[0].comentario === 'Buen cuero', JSON.stringify(r.data));
    r = await api('GET', '/api/chat/contactos', { token: prov.token });
    check('…y la conversación', r.data.some((c) => c.UsuarioID === ana.id && c.NombreRazonSocial === 'Cuenta eliminada'), JSON.stringify(r.data));
    r = await api('POST', '/api/chat/enviar', { token: prov.token, body: { destinatarioId: ana.id, texto: '¿Sigues ahí?' } });
    check('Escribirle → 409 con la razón', r.status === 409 && /eliminó su cuenta/.test(r.data.message), JSON.stringify(r));
    check('Su perfil público ya no existe → 404', (await api('GET', `/api/usuarios/${ana.id}/publico`)).status === 404);

    // ------------------------------------------------ el administrador no la revive ni borra lo conservado
    r = await api('GET', '/api/admin/usuarios', { token: ctx.admin.token });
    check('No sale en la lista del administrador', !r.data.some((u) => u.UsuarioID === ana.id) && r.data.some((u) => u.UsuarioID === beto.id));
    const intentos = await Promise.all([
        api('PUT', `/api/admin/usuarios/${ana.id}/estado`, { token: ctx.admin.token, body: { nuevoEstado: 'Activo' } }),
        api('PUT', `/api/admin/usuarios/${ana.id}/correo`, { token: ctx.admin.token, body: { correo: 'revivir@prueba.com' } }),
        api('DELETE', `/api/admin/usuarios/${ana.id}`, { token: ctx.admin.token }),
    ]);
    check('…ni puede reactivarla, ponerle correo o borrar sus registros → 404', intentos.every((x) => x.status === 404), JSON.stringify(intentos.map((x) => x.status)));
    check('Se puede volver a registrar con el mismo correo', (await ctx.reg(ana.correo, 'Emprendedor', { nombre: 'Taller Nuevo' })).status === 200);

    // ------------------------------------------------ eliminar a quien vende, con una subasta ya cerrada
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [subasta]);
    r = await eliminar(prov);
    check('Subasta vencida sin cerrar, con pujas → 409', r.status === 409 && r.data.subastasConPujas === 1, JSON.stringify(r));
    await api('POST', '/api/admin/subastas/cerrar-vencidas', { token: ctx.admin.token });
    const [{ TratoID: ganado }] = await q(`SELECT trato_id FROM tratos_cerrados WHERE tipo_origen = 'Subasta' AND origen_id = $1`, [subasta]);
    await api('PUT', `/api/tratos/${ganado}/estado`, { token: beto.token, body: { estado: 'Completado' } });
    await api('PUT', `/api/tratos/${ganado}/estado`, { token: prov.token, body: { estado: 'Completado' } });
    await publicar('Otro lote sin pujas');
    r = await eliminar(prov);
    check('Con todo terminado, el proveedor se elimina', r.status === 200, JSON.stringify(r));
    check('Se van sus publicaciones y la subasta sin pujas; queda la que alguien ganó', (await contar('ofertas WHERE proveedor_id = $1', prov.id)) === 0 && (await contar('subastas WHERE proveedor_id = $1', prov.id)) === 1);
    const deProv = await rastros(prov.correo, 'Curtiembre Adiós', '87654321', 'J0319999999999');
    check('No queda su nombre, correo, teléfono ni RUC en ninguna tabla', deProv.length === 0, JSON.stringify(deProv));
    r = await api('GET', `/api/tratos/${ganado}/comprobante`, { token: beto.token });
    check('Quien ganó conserva su comprobante', r.status === 200 && r.data.monto === 200 && r.data.proveedor.nombre === 'Cuenta eliminada' && r.data.proveedor.ruc === null, JSON.stringify(r.data));
    r = await api('POST', `/api/tratos/${ganado}/calificacion`, { token: beto.token, body: { puntuacion: 5 } });
    check('…y todavía puede calificar el trato', r.status === 201, JSON.stringify(r));

    // ------------------------------------------------ adivinar la contraseña
    for (let i = 0; i < 5; i++) await eliminar(beto, 'mala' + i);
    r = await eliminar(beto);
    check('Tras 5 contraseñas equivocadas → 429, aunque la sexta sea la buena', r.status === 429 && (await fila(beto)).e === null, JSON.stringify(r));

    // ------------------------------------------------ páginas legales
    for (const [ruta, titulo] of [['/terminos', 'Términos y condiciones'], ['/privacidad', 'Política de privacidad']]) {
        const res = await fetch(B + ruta);
        const html = await res.text();
        check(`${ruta} se lee sin sesión`, res.status === 200 && html.includes(`<h1>${titulo}</h1>`), String(res.status));
    }
}
