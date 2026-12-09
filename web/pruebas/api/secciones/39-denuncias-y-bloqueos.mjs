// 38. Denunciar y bloquear
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('38. Denuncias y bloqueos');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token, nombre, correo };
    };
    const contar = async (sql, ...p) => (await q(`SELECT count(*)::int n FROM ${sql}`, p))[0].n;
    const prov = await crear('mod.prov@prueba.com', 'Proveedor', 'Curtiembre Moderada');
    const ana = await crear('mod.ana@prueba.com', 'Emprendedor', 'Taller Anabel');
    const beto = await crear('mod.beto@prueba.com', 'Emprendedor', 'Taller Bernabé');
    const [{ UsuarioID: adminId }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = 'admin@prueba.com'`);
    const admin = { id: adminId, token: ctx.admin.token };

    const publicar = async (titulo, extra = {}) => (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 100, unidad: 'par', categoriaId: 1, ...extra } })).data.ofertaId;
    const subastaDe = async (id) => (await q(`SELECT subasta_id FROM subastas WHERE oferta_id = $1`, [id]))[0].SubastaID;
    const escribir = (de, para, texto = 'Hola') => api('POST', '/api/chat/enviar', { token: de.token, body: { destinatarioId: para.id, texto } });
    const comprar = (u, ofertaId) => api('POST', `/api/ofertas/${ofertaId}/compra`, { token: u.token, body: { cantidad: 1 } });
    const pujar = (u, subastaId, montoPuja) => api('POST', '/api/pujas', { token: u.token, body: { subastaId, montoPuja } });
    const bloquear = (de, id, metodo = 'PUT') => api(metodo, `/api/bloqueos/${id}`, { token: de?.token });
    const denunciar = (u, body) => api('POST', '/api/denuncias', { token: u?.token, body });

    const directa = await publicar('Suela para bloquear', { subasta: false });
    const otraDirecta = await publicar('Plantilla para bloquear', { subasta: false });
    const ofertaSubasta = await publicar('Cuero para bloquear');
    const subasta = await subastaDe(ofertaSubasta);
    const { tratoId } = (await comprar(ana, directa)).data;
    await pujar(ana, subasta, 150);
    await escribir(ana, prov, 'Hola, antes de todo');

    // ------------------------------------------------ bloquear
    check('Bloquear sin sesión → 401', (await bloquear(null, prov.id)).status === 401);
    check('Bloquearse → 400', (await bloquear(ana, ana.id)).status === 400);
    check('Bloquear a un administrador → 403', (await bloquear(ana, admin.id)).status === 403);
    check('Bloquear a quien no existe → 404', (await bloquear(ana, 99999999)).status === 404);
    r = await bloquear(ana, prov.id, 'GET');
    check('Antes de bloquear: dice que hay un trato abierto', r.status === 200 && r.data.bloqueada === false && r.data.tratosAbiertos === 1, JSON.stringify(r));
    r = await bloquear(ana, prov.id);
    check('Bloquear → 200 (y repetirlo no falla)', r.status === 200 && (await bloquear(ana, prov.id)).status === 200 && (await contar('bloqueos WHERE bloqueador_id = $1', ana.id)) === 1);
    check('…la otra persona no recibe ningún aviso', (await contar(`notificaciones WHERE usuario_id = $1 AND fecha_creacion > now() - interval '5 seconds' AND mensaje ILIKE '%bloque%'`, prov.id)) === 0);

    r = await escribir(prov, ana);
    check('Quien fue bloqueado no puede escribir → 403 sin decir por qué', r.status === 403 && r.data.message === 'No puedes hacer esto con esta persona.', JSON.stringify(r));
    r = await escribir(ana, prov);
    check('Quien bloqueó tampoco, y se le dice cómo arreglarlo', r.status === 403 && /Desbloquéala/.test(r.data.message), JSON.stringify(r));
    r = await comprar(ana, otraDirecta);
    check('No puede pedir una compra nueva → 403', r.status === 403 && (await contar("tratos_cerrados WHERE tipo_origen = 'Oferta' AND origen_id = $1", otraDirecta)) === 0, JSON.stringify(r));
    r = await pujar(ana, subasta, 300);
    const precio = (await q(`SELECT precio_actual::float p FROM subastas WHERE subasta_id = $1`, [subasta]))[0].p;
    check('No puede pujar → 403, y el precio no cambió', r.status === 403 && precio === 150 && (await contar('pujas WHERE subasta_id = $1', subasta)) === 1, JSON.stringify({ r, precio }));
    r = await api('PUT', `/api/tratos/${tratoId}/estado`, { token: prov.token, body: { estado: 'EnProceso' } });
    const r2 = await api('PUT', `/api/tratos/${tratoId}/estado`, { token: ana.token, body: { estado: 'Completado' } });
    check('El trato abierto se sigue completando', r.status === 200 && r2.status === 200, JSON.stringify([r, r2]));

    r = await api('GET', '/api/chat/contactos', { token: ana.token });
    check('Mis contactos dicen a quién bloqueé', r.data.find((c) => c.UsuarioID === prov.id)?.Bloqueada === true, JSON.stringify(r.data));
    r = await api('GET', '/api/chat/contactos?q=Anabel', { token: prov.token });
    const r3 = await api('GET', '/api/chat/contactos?q=Anabel', { token: beto.token });
    check('El buscador no muestra a quien me bloqueó (a los demás sí)', r.data.length === 0 && r3.data.some((c) => c.UsuarioID === ana.id), JSON.stringify([r.data, r3.data]));

    // La subasta cierra aunque haya un bloqueo: la puja ya hecha vale
    await q(`UPDATE subastas SET fecha_fin = now() - interval '1 minute' WHERE subasta_id = $1`, [subasta]);
    await api('POST', '/api/admin/subastas/cerrar-vencidas', { token: admin.token });
    check('Una subasta con bloqueo cierra y crea el trato con quien ganó', (await contar(`tratos_cerrados WHERE tipo_origen = 'Subasta' AND origen_id = $1 AND emprendedor_id = $2`, subasta, ana.id)) === 1);

    r = await bloquear(ana, prov.id, 'DELETE');
    check('Desbloquear → 200 y todo vuelve', r.status === 200 && (await escribir(prov, ana, 'Ya podemos hablar')).status === 200 && (await comprar(ana, otraDirecta)).status === 201);

    // ------------------------------------------------ denunciar: validaciones
    const publicacion = (ofertaId, extra = {}) => ({ tipo: 'Publicacion', ofertaId, motivo: 'Estafa', ...extra });
    check('Denunciar sin sesión → 401', (await denunciar(null, publicacion(directa))).status === 401);
    check('Sin motivo → 400', (await denunciar(ana, publicacion(directa, { motivo: 'Feo' }))).status === 400);
    check('Con «Otro» y sin detalle → 400', (await denunciar(ana, publicacion(directa, { motivo: 'Otro', detalle: '  ' }))).status === 400);
    check('Detalle de más de 1000 caracteres → 400', (await denunciar(ana, publicacion(directa, { detalle: 'x'.repeat(1001) }))).status === 400);
    check('Sin decir qué se denuncia → 400', (await denunciar(ana, { motivo: 'Estafa' })).status === 400);
    check('Su propia publicación → 400', (await denunciar(prov, publicacion(directa))).status === 400);
    check('A sí misma → 400', (await denunciar(ana, { tipo: 'Persona', usuarioId: ana.id, motivo: 'Acoso' })).status === 400);
    check('Una publicación que no existe → 404', (await denunciar(ana, publicacion(99999999))).status === 404);
    r = await denunciar(beto, { tipo: 'Conversacion', usuarioId: prov.id, motivo: 'Acoso' });
    check('Una conversación sin mensajes (no se puede leer una ajena) → 409', r.status === 409, JSON.stringify(r));

    // ------------------------------------------------ denunciar una publicación
    r = await denunciar(ana, publicacion(directa, { detalle: 'Me pidió pagar por adelantado' }));
    check('Denunciar una publicación → 201', r.status === 201, JSON.stringify(r));
    check('…la misma otra vez mientras está pendiente → 409', (await denunciar(ana, publicacion(directa))).status === 409);
    const aviso = (await q(`SELECT titulo, mensaje, enlace FROM notificaciones WHERE usuario_id = $1 AND tipo = 'DenunciaRecibida' ORDER BY notificacion_id DESC LIMIT 1`, [admin.id]))[0];
    check('Al administrador le llega un aviso, sin nombres', aviso?.Enlace === '/admin#denuncias' && !/Anabel|Moderada/.test(aviso.Mensaje), JSON.stringify(aviso));
    await api('PUT', `/api/ofertas/${directa}`, { token: prov.token, body: { titulo: 'Suela cambiada', precio: 100, unidad: 'par', categoriaId: 1 } });
    await api('DELETE', `/api/ofertas/${directa}`, { token: prov.token, body: { proveedorId: prov.id } });
    const lista = async (u = admin) => api('GET', '/api/admin/denuncias', { token: u.token });
    r = await lista();
    const dePublicacion = r.data.datos.find((d) => d.tipo === 'Publicacion' && d.denunciadoId === prov.id);
    check('La copia sigue igual aunque la publicación se editó y se borró', dePublicacion?.copia?.titulo === 'Suela para bloquear' && dePublicacion.ofertaId === null && dePublicacion.detalle === 'Me pidió pagar por adelantado', JSON.stringify(dePublicacion));

    // ------------------------------------------------ denunciar una conversación
    for (let i = 1; i <= 34; i++) await q(`INSERT INTO mensajes_chat (remitente_id, destinatario_id, contenido_texto) VALUES ($1, $2, $3) RETURNING mensaje_id`, i % 2 ? [prov.id, ana.id, `Mensaje ${i}`] : [ana.id, prov.id, `Mensaje ${i}`]);
    r = await denunciar(ana, { tipo: 'Conversacion', usuarioId: prov.id, motivo: 'Acoso' });
    check('Denunciar una conversación → 201', r.status === 201, JSON.stringify(r));
    const deConversacion = (await lista()).data.datos.find((d) => d.tipo === 'Conversacion');
    const m = deConversacion?.copia?.mensajes ?? [];
    check('…se copian los últimos 30 mensajes, en orden y marcando los de la persona denunciada', m.length === 30 && m[29].texto === 'Mensaje 34' && m[29].suyo === false && m[28].suyo === true, JSON.stringify(m.slice(-3)));

    // ------------------------------------------------ quién ve qué
    check('Sin ser admin no se ven las denuncias → 403', (await lista(prov)).status === 403);
    r = await api('PUT', `/api/admin/denuncias/${deConversacion.id}`, { token: prov.token, body: { estado: 'Descartada' } });
    check('…ni se cierran → 403', r.status === 403);
    const datosProv = (await api('GET', '/api/cuenta/datos', { token: prov.token })).data;
    const datosAna = (await api('GET', '/api/cuenta/datos', { token: ana.token })).data;
    check('«Mis datos» de la persona denunciada no dice quién la denunció', datosProv.denuncias.length === 0 && datosProv.bloqueos.length === 0 && !JSON.stringify(datosProv).includes('pagar por adelantado'), JSON.stringify(datosProv.denuncias));
    check('…y los de quien denunció traen sus denuncias', datosAna.denuncias.length === 2 && datosAna.denuncias.every((d) => d.otraPersona === prov.nombre), JSON.stringify(datosAna.denuncias));
    r = await denunciar(beto, { tipo: 'Persona', usuarioId: admin.id, motivo: 'Acoso', detalle: 'Prueba' });
    const contraAdmin = (await q(`SELECT denuncia_id AS did FROM denuncias WHERE denunciado_id = $1`, [admin.id]))[0]?.did;
    check('A un administrador se le puede denunciar', r.status === 201 && !!contraAdmin, JSON.stringify(r));
    check('…pero no ve ni cierra las denuncias contra su cuenta', !(await lista()).data.datos.some((d) => d.denunciadoId === admin.id) && (await api('PUT', `/api/admin/denuncias/${contraAdmin}`, { token: admin.token, body: { estado: 'Descartada' } })).status === 404);

    // ------------------------------------------------ cerrar
    r = await lista();
    check('Las pendientes salen primero, con cuántas personas denunciaron a la cuenta', r.data.pendientes >= 2 && r.data.datos[0].estado === 'Pendiente' && dePublicacion.personasQueDenunciaron === 1, JSON.stringify(r.data).slice(0, 300));
    const cerrar = (id, body, u = admin) => api('PUT', `/api/admin/denuncias/${id}`, { token: u.token, body });
    check('Estado no válido → 400', (await cerrar(dePublicacion.id, { estado: 'Pendiente' })).status === 400);
    check('Nota de más de 500 caracteres → 400', (await cerrar(dePublicacion.id, { estado: 'Resuelta', nota: 'x'.repeat(501) })).status === 400);
    check('Una que no existe → 404', (await cerrar(99999999, { estado: 'Resuelta' })).status === 404);
    r = await cerrar(dePublicacion.id, { estado: 'Resuelta', nota: 'Suspendida una semana' });
    check('Cerrarla → 200; otra vez → 409', r.status === 200 && (await cerrar(dePublicacion.id, { estado: 'Descartada' })).status === 409, JSON.stringify(r));
    const revisada = (await q(`SELECT mensaje FROM notificaciones WHERE usuario_id = $1 AND tipo = 'DenunciaRevisada'`, [ana.id]))[0];
    check('A quien denunció le llega un aviso sin la decisión ni la nota', !!revisada && !/Suspendida|Resuelta/.test(revisada.Mensaje), JSON.stringify(revisada));
    const cerrada = (await lista()).data.datos.find((d) => d.id === dePublicacion.id);
    check('…y en el panel queda revisada, con la nota', cerrada.estado === 'Resuelta' && cerrada.nota === 'Suspendida una semana' && !!cerrada.revisada);

    // ------------------------------------------------ las copias se borran 6 meses después
    await q(`UPDATE denuncias SET revisada_en = now() - interval '7 months' WHERE denuncia_id = $1`, [dePublicacion.id]);
    r = await api('GET', '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } });
    const vieja = (await q(`SELECT copia AS cp, detalle AS dt, estado AS st FROM denuncias WHERE denuncia_id = $1`, [dePublicacion.id]))[0];
    check('El cron vacía la copia y el detalle de las revisadas hace más de 6 meses', r.status === 200 && r.data.copiasBorradas >= 1 && vieja.cp === null && vieja.dt === null && vieja.st === 'Resuelta', JSON.stringify({ r: r.data, vieja }));
    check('…y no toca las pendientes', (await q(`SELECT copia AS cp FROM denuncias WHERE denuncia_id = $1`, [deConversacion.id]))[0].cp !== null);

    // ------------------------------------------------ eliminar la cuenta
    const carla = await crear('mod.carla@prueba.com', 'Emprendedor', 'Taller Carlota');
    await escribir(carla, prov, 'Hola, tengo una duda');
    await denunciar(carla, { tipo: 'Persona', usuarioId: prov.id, motivo: 'Otro', detalle: 'Me llamo Carlota y me engañó' });
    await denunciar(carla, { tipo: 'Conversacion', usuarioId: prov.id, motivo: 'Acoso' });
    await denunciar(prov, { tipo: 'Persona', usuarioId: carla.id, motivo: 'Publicidad' });
    await bloquear(carla, prov.id);
    const deCarla = (await q(`SELECT denuncia_id AS did FROM denuncias WHERE denunciante_id = $1 AND tipo = 'Conversacion'`, [carla.id]))[0].did;
    await cerrar(deCarla, { estado: 'Descartada' });
    r = await api('DELETE', '/api/cuenta', { token: carla.token, body: { contrasena: 'Clave123' } });
    check('Eliminar la cuenta borra sus bloqueos y sus denuncias revisadas', r.status === 200 && (await contar('bloqueos WHERE bloqueador_id = $1 OR bloqueado_id = $1', carla.id)) === 0 && (await contar('denuncias WHERE denuncia_id = $1', deCarla)) === 0, JSON.stringify(r));
    const pendientes = await q(`SELECT denuncia_id AS did FROM denuncias WHERE (denunciante_id = $1 OR denunciado_id = $1) AND estado = 'Pendiente'`, [carla.id]);
    check('…pero las pendientes esperan a que alguien las revise', pendientes.length === 2);
    for (const p of pendientes) await cerrar(p.did, { estado: 'Resuelta' });
    const tablas = (await q(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`)).map((x) => x.t);
    const rastros = [];
    for (const t of tablas) for (const x of ['Carlota', carla.correo]) if (await contar(`"${t}" f WHERE f::text ILIKE '%' || $1 || '%'`, x)) rastros.push(`${t}: ${x}`);
    check('Al revisarlas se vacía su copia: ya no queda su nombre en ninguna tabla', rastros.length === 0, JSON.stringify(rastros));
    check('A la cuenta eliminada no le llega el aviso de revisión', (await contar(`notificaciones WHERE usuario_id = $1 AND tipo = 'DenunciaRevisada'`, carla.id)) === 0);

    // ------------------------------------------------ límite al día
    for (let i = 0; i < 9; i++) await denunciar(beto, { tipo: 'Persona', usuarioId: prov.id, motivo: 'Estafa' });
    r = await denunciar(beto, { tipo: 'Persona', usuarioId: ana.id, motivo: 'Estafa' });
    check('La denuncia número 11 del día → 429', r.status === 429, JSON.stringify(r));
}
