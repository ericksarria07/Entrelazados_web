// 56. Bitácora de administración (lib/bitacora.ts): cada acción de un administrador deja su registro
// con quién, sobre quién y qué cambió; si la acción falla, no queda nada. La lista es solo para
// administradores, con filtros y páginas, y la corrida de cada hora borra lo de hace más de 2 años.
import { B, api, check, seccion, q } from '../contexto.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

export default async function correr(ctx) {
    let r;
    seccion('56. Bitácora de administración');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token, correo };
    };
    const prov = await crear('bitacora.prov@prueba.com', 'Proveedor', 'Curtiembre Auditada');
    const emp = await crear('bitacora.emp@prueba.com', 'Emprendedor', 'Taller Auditado');
    const borrar = await crear('bitacora.borrar@prueba.com', 'Emprendedor', 'Taller Que Se Va');
    const admin = { token: ctx.admin.token, id: ctx.admin.id };
    const A = (metodo, url, body) => api(metodo, url, { token: admin.token, body });
    // El último registro de una acción (alias propios: q() cambia los nombres de columnas conocidas)
    const ultimo = async (accion) =>
        (await q(`SELECT admin_id AS "a1", usuario_id AS "u1", objetivo_tipo AS "t1", objetivo_id AS "o1", detalle AS "d1", ip AS "ip1"
                  FROM bitacora_admin WHERE accion = $1 ORDER BY registro_id DESC LIMIT 1`, [accion]))[0];
    const cuantos = async (accion) => (await q(`SELECT count(*)::int AS "n1" FROM bitacora_admin WHERE accion = $1`, [accion]))[0].n1;
    await q(`DELETE FROM bitacora_admin`);

    // ---------- Quién puede ver la bitácora
    check('Sin sesión → 401', (await api('GET', '/api/admin/bitacora')).status === 401);
    check('Quien no es admin → 403', (await api('GET', '/api/admin/bitacora', { token: emp.token })).status === 403);

    // ---------- Si la acción falla, no queda registro
    check('Suspender sin motivo (400) no deja registro', (await A('PUT', `/api/admin/usuarios/${emp.id}/estado`, { nuevoEstado: 'Suspendido' })).status === 400 && (await cuantos('usuario_estado')) === 0);
    r = await A('PUT', `/api/admin/usuarios/${emp.id}/correo`, { correo: prov.correo });
    check('Un correo repetido (409) no deja registro', r.status === 409 && (await cuantos('usuario_correo')) === 0, JSON.stringify(r.data));

    // ---------- Cada acción deja el suyo
    r = await A('PUT', `/api/admin/usuarios/${emp.id}/estado`, { nuevoEstado: 'Suspendido', motivo: 'Prueba de la bitácora', dias: 2 });
    let f = await ultimo('usuario_estado');
    check('Suspender: admin, usuario y antes/después con el motivo', r.status === 200 && f.a1 === admin.id && f.u1 === emp.id && f.t1 === 'Usuario' && f.o1 === emp.id
        && f.d1.antes === 'Activo' && f.d1.despues === 'Suspendido' && f.d1.motivo === 'Prueba de la bitácora' && f.d1.dias === 2 && !!f.ip1, JSON.stringify(f));
    await A('PUT', `/api/admin/usuarios/${emp.id}/estado`, { nuevoEstado: 'Activo' });
    f = await ultimo('usuario_estado');
    check('Reactivar también queda', f.d1.antes === 'Suspendido' && f.d1.despues === 'Activo', JSON.stringify(f));

    r = await A('PUT', `/api/admin/usuarios/${emp.id}/correo`, { correo: 'bitacora.emp2@prueba.com' });
    f = await ultimo('usuario_correo');
    check('Corregir el correo guarda el de antes y el nuevo', r.status === 200 && f.d1.antes === emp.correo && f.d1.despues === 'bitacora.emp2@prueba.com', JSON.stringify(f));
    await q(`UPDATE usuarios SET correo_verificado = false WHERE usuario_id = $1`, [emp.id]);
    r = await A('PUT', `/api/admin/usuarios/${emp.id}/verificar`);
    check('Dar el correo por confirmado', r.status === 200 && (await ultimo('usuario_confirmar_correo'))?.u1 === emp.id);

    r = await A('PUT', `/api/admin/usuarios/${prov.id}/verificacion`, { verificado: true });
    f = await ultimo('usuario_insignia');
    check('Dar la insignia a mano', r.status === 200 && f.u1 === prov.id && f.d1.despues === 'Verificado', JSON.stringify(f));
    await A('PUT', `/api/admin/usuarios/${prov.id}/verificacion`, { verificado: false });

    // Documentos de verificación: ver una foto y revisar
    const fd = new FormData();
    [PNG, PNG].forEach((d, i) => fd.append('documento', new Blob([d], { type: 'image/png' }), `doc${i}.png`));
    await q(`DELETE FROM limites_uso WHERE clave LIKE 'verificacion:%'`);
    r = await fetch(B + '/api/cuenta/verificacion', { method: 'POST', headers: { Authorization: 'Bearer ' + prov.token }, body: fd });
    check('(el proveedor manda sus documentos)', r.status === 200);
    const foto = await fetch(`${B}/api/admin/verificaciones/${prov.id}/foto/identidad`, { headers: { Authorization: 'Bearer ' + admin.token } });
    f = await ultimo('verificacion_ver_foto');
    check('Abrir una foto de verificación queda registrado', foto.status === 200 && f?.u1 === prov.id && f.d1.tipo === 'identidad', JSON.stringify(f));
    await fetch(`${B}/api/admin/verificaciones/${prov.id}/foto/selfie`, { headers: { Authorization: 'Bearer ' + emp.token } });
    check('…y una petición rechazada (403) no', (await cuantos('verificacion_ver_foto')) === 1);
    r = await A('PUT', `/api/admin/verificaciones/${prov.id}`, { aprobar: false, motivo: 'La foto de la cédula está borrosa.' });
    f = await ultimo('verificacion_revisar');
    check('Rechazar la verificación guarda el resultado y el motivo', r.status === 200 && f.d1.resultado === 'Rechazado' && /borrosa/.test(f.d1.motivo), JSON.stringify(f));
    check('…y nunca la ruta de los documentos', !(await q(`SELECT detalle::text AS "t1" FROM bitacora_admin`)).some((x) => /verificacion\//.test(x.t1)));

    // Publicación, categoría, denuncia, error, subastas, dos pasos
    const { insertId: oferta } = await q(
        `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
         SELECT $1, 'Cuero de la bitácora', min(categoria_id), 100, 'par', 0 FROM categorias_materiales RETURNING oferta_id`, [prov.id]);
    r = await A('DELETE', `/api/admin/ofertas/${oferta}`);
    f = await ultimo('oferta_eliminar');
    check('Retirar una publicación: el proveedor afectado y el título', r.status === 200 && f.o1 === oferta && f.u1 === prov.id && f.d1.titulo === 'Cuero de la bitácora', JSON.stringify(f));
    const { insertId: propia } = await q(
        `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
         SELECT $1, 'La borra su dueño', min(categoria_id), 100, 'par', 0 FROM categorias_materiales RETURNING oferta_id`, [prov.id]);
    await api('DELETE', `/api/ofertas/${propia}`, { token: prov.token });
    check('…cuando la borra su dueño no se anota', (await cuantos('oferta_eliminar')) === 1);

    // El admin también puede editar y borrar por la ruta de las publicaciones: queda igual
    const { insertId: ajena } = await q(
        `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
         SELECT $1, 'Cuero que edita el admin', min(categoria_id), 100, 'par', 0 FROM categorias_materiales RETURNING oferta_id`, [prov.id]);
    const cat = (await q(`SELECT categoria_id FROM ofertas WHERE oferta_id = $1`, [ajena]))[0].CategoriaID;
    const cambios = { titulo: 'Cuero que edita el admin', precio: 90, unidad: 'par', categoriaId: cat };
    r = await A('PUT', `/api/ofertas/${ajena}`, cambios);
    f = await ultimo('oferta_editar');
    check('Editar la publicación de otra persona: dueño y precio antes y después', r.status === 200 && f?.o1 === ajena && f.u1 === prov.id && /100/.test(f.d1.antes) && /90/.test(f.d1.despues), JSON.stringify([r.data, f]));
    await api('PUT', `/api/ofertas/${ajena}`, { token: prov.token, body: cambios });
    check('…cuando la edita su dueño no se anota', (await cuantos('oferta_editar')) === 1);
    r = await A('DELETE', `/api/ofertas/${ajena}`);
    check('Borrarla desde la ruta de publicaciones también queda', r.status === 200 && (await ultimo('oferta_eliminar')).o1 === ajena, JSON.stringify(r.data));

    r = await A('POST', '/api/admin/categorias', { nombreCategoria: 'Hebillas de bitácora' });
    f = await ultimo('categoria_crear');
    check('Crear una categoría', r.status === 200 && f.t1 === 'Categoria' && f.o1 === r.data.id && f.d1.nombre === 'Hebillas de bitácora', JSON.stringify(f));

    const { insertId: denuncia } = await q(
        `INSERT INTO denuncias (denunciante_id, denunciado_id, tipo, motivo, detalle) VALUES ($1, $2, 'Persona', 'Estafa', 'Me cobró y no entregó') RETURNING denuncia_id`,
        [emp.id, prov.id]);
    r = await A('PUT', `/api/admin/denuncias/${denuncia}`, { estado: 'Resuelta', nota: 'Se habló con el proveedor' });
    f = await ultimo('denuncia_revisar');
    check('Cerrar una denuncia: la persona denunciada y la decisión', r.status === 200 && f.o1 === denuncia && f.u1 === prov.id && f.d1.estado === 'Resuelta', JSON.stringify(f));
    check('…cerrarla otra vez (409) no suma', (await A('PUT', `/api/admin/denuncias/${denuncia}`, { estado: 'Descartada' })).status === 409 && (await cuantos('denuncia_revisar')) === 1);

    const { insertId: error } = await q(
        `INSERT INTO errores_servidor (firma, metodo, ruta, mensaje) VALUES (md5(random()::text), 'GET', '/api/bitacora-prueba', 'falló') RETURNING error_id`);
    r = await A('PUT', `/api/admin/errores/${error}/resuelto`);
    check('Marcar un error como resuelto', r.status === 200 && (await ultimo('error_resolver'))?.d1.ruta === 'GET /api/bitacora-prueba');

    r = await A('POST', '/api/admin/subastas/cerrar-vencidas');
    check('Cerrar las subastas vencidas a mano', r.status === 200 && (await ultimo('subastas_cerrar'))?.t1 === 'Subastas');

    await q(`UPDATE usuarios SET dos_pasos_metodo = 'correo' WHERE usuario_id = $1`, [emp.id]);
    r = await A('DELETE', `/api/admin/usuarios/${emp.id}/dos-pasos`);
    check('Quitar la verificación en dos pasos', r.status === 200 && (await ultimo('usuario_quitar_dos_pasos'))?.u1 === emp.id);

    r = await A('DELETE', `/api/admin/usuarios/${borrar.id}`);
    f = await ultimo('usuario_eliminar');
    check('Eliminar una cuenta: el registro sigue aunque la cuenta ya no exista', r.status === 200 && f.u1 === borrar.id && f.d1.nombre === 'Taller Que Se Va', JSON.stringify(f));

    // ---------- La lista
    r = await A('GET', '/api/admin/bitacora?pagina=1');
    const fila = r.data.datos?.find((x) => x.accion === 'usuario_correo');
    check('La lista trae nombres, texto de la acción y el detalle', r.status === 200 && r.data.total >= 14 && fila?.admin && fila.usuario === 'Taller Auditado' && fila.texto === 'Corrigió el correo' && fila.detalle.despues === 'bitacora.emp2@prueba.com', JSON.stringify(fila));
    check('…la más reciente primero, y con las acciones y admins para los filtros', r.data.datos[0].accion === 'usuario_eliminar' && r.data.acciones.usuario_estado && r.data.admins.some((a) => a.id === admin.id), JSON.stringify(r.data.admins));
    check('…la cuenta borrada sale sin nombre', r.data.datos[0].usuario === null && r.data.datos[0].usuarioId === borrar.id);
    r = await A('GET', `/api/admin/bitacora?pagina=1&usuario=${emp.id}`);
    check('Filtrar por usuario afectado', r.status === 200 && r.data.total >= 5 && r.data.datos.every((x) => x.usuarioId === emp.id), String(r.data.total));
    r = await A('GET', `/api/admin/bitacora?pagina=1&accion=usuario_estado&admin=${admin.id}`);
    check('Filtrar por acción y administrador', r.status === 200 && r.data.total === 2 && r.data.datos.every((x) => x.accion === 'usuario_estado'), String(r.data.total));
    r = await A('GET', '/api/admin/bitacora?pagina=1&desde=2099-01-01');
    check('Filtrar por fechas', r.status === 200 && r.data.total === 0);
    const hoy = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Managua' });
    r = await A('GET', `/api/admin/bitacora?pagina=1&desde=${hoy}&hasta=${hoy}`);
    check('…hoy (hora de Nicaragua) incluye todo lo de esta sección', r.data.total >= 14, String(r.data.total));
    // Un día es de medianoche a medianoche en Managua (UTC−6), sin importar la hora de la corrida
    await q(`INSERT INTO bitacora_admin (admin_id, accion, objetivo_tipo, objetivo_id, creada_en) VALUES
             ($1, 'categoria_crear', 'Categoria', 900001, '2026-01-10 23:30:00-06'), ($1, 'categoria_crear', 'Categoria', 900002, '2026-01-11 00:30:00-06'),
             ($1, 'categoria_crear', 'Categoria', 900003, '2026-01-10 00:10:00-06')`, [admin.id]);
    r = await A('GET', '/api/admin/bitacora?pagina=1&desde=2026-01-10&hasta=2026-01-10');
    check('Las fechas son días de Nicaragua: entra de 00:10 a 23:30 de ese día y no la de 00:30 del siguiente',
        r.status === 200 && r.data.datos.map((x) => x.objetivoId).sort().join() === '900001,900003', JSON.stringify(r.data.datos.map((x) => [x.objetivoId, x.fecha])));
    await q(`DELETE FROM bitacora_admin WHERE objetivo_id IN (900001, 900002, 900003)`);
    check('Un filtro mal escrito → 400', (await A('GET', '/api/admin/bitacora?accion=borrar_todo')).status === 400 && (await A('GET', '/api/admin/bitacora?desde=ayer')).status === 400);
    r = await A('GET', '/api/admin/bitacora?pagina=2&porPagina=5');
    check('Paginada', r.status === 200 && r.data.pagina === 2 && r.data.datos.length === 5 && r.data.paginas >= 3);

    // ---------- Descargar mis datos: qué y cuándo, sin quién ni denuncias
    const datos = await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + prov.token } }).then((x) => x.json());
    const acciones = datos.accionesDeAdministracion ?? [];
    check('Descargar mis datos trae lo que hizo la administración sobre la cuenta', acciones.some((a) => a.accion === 'Vio una foto de verificación') && acciones.some((a) => a.accion === 'Retiró una publicación'), JSON.stringify(acciones));
    check('…sin quién lo hizo ni las denuncias en su contra', acciones.every((a) => Object.keys(a).join() === 'accion,fecha') && !acciones.some((a) => /denuncia/i.test(a.accion)));

    // ---------- Conservación: 2 años
    await q(`INSERT INTO bitacora_admin (admin_id, accion, objetivo_tipo, creada_en) VALUES ($1, 'categoria_crear', 'Categoria', now() - interval '2 years 1 day')`, [admin.id]);
    const corrida = await fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    const viejos = (await q(`SELECT count(*)::int AS "n1" FROM bitacora_admin WHERE creada_en < now() - interval '2 years'`))[0].n1;
    check('La corrida de cada hora borra lo de hace más de 2 años y deja lo demás', corrida.bitacoraBorrada === 1 && viejos === 0 && (await cuantos('usuario_estado')) === 2, JSON.stringify(corrida));
}
