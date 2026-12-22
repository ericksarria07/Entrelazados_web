// 59. Compra en grupo (lib/grupos.ts): abrir, sumarse dentro del radio, la suma tope por lo disponible,
// lograr la meta (una solicitud por participante al precio de la meta), dos que completan a la vez,
// vencer sin llegar y publicación borrada
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, B, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('59. Compra en grupo');
    const clave = bcrypt.hashSync('Clave123', 4);
    const crear = async (correo, rol, nombre, depto = 'Managua') => {
        const { insertId: id } = await q(
            `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
             VALUES ($1, $2, $3, 'Activo', true, $4, now()) RETURNING usuario_id`,
            [correo, clave, rol, VERSION_LEGAL]
        );
        await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id)
                 VALUES ($1, $2, '88880000', (SELECT departamento_id FROM departamentos WHERE nombre_departamento = $3))`, [id, nombre, depto]);
        if (rol === 'Proveedor') await q(`INSERT INTO proveedores (usuario_id, nombre_comercial) VALUES ($1, $2)`, [id, nombre]);
        else await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)`, [id, nombre]);
        const { data } = await ctx.login(correo, 'Clave123');
        return { id, token: data.token };
    };
    const prov = await crear('grupo.prov@prueba.com', 'Proveedor', 'Curtiembre Grupo');
    const e1 = await crear('grupo.e1@prueba.com', 'Emprendedor', 'Taller Grupo Uno');
    const e2 = await crear('grupo.e2@prueba.com', 'Emprendedor', 'Taller Grupo Dos');
    const e3 = await crear('grupo.e3@prueba.com', 'Emprendedor', 'Taller Grupo Tres');
    const e4 = await crear('grupo.e4@prueba.com', 'Emprendedor', 'Taller Grupo Cuatro');
    const lejos = await crear('grupo.lejos@prueba.com', 'Emprendedor', 'Taller Lejano', 'León');
    const categoria = (await q(`SELECT categoria_id FROM categorias_materiales ORDER BY categoria_id LIMIT 1`))[0].CategoriaID;
    const publicar = async (titulo, extra = {}) =>
        (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 50, unidad: 'pie²', categoriaId: categoria, subasta: false, ...extra } })).data.ofertaId;
    const oferta = await publicar('Cuero para compra en grupo', { escalones: [{ desde: 100, precio: 40 }], cantidadDisponible: 150 });
    const sinEscalones = await publicar('Cuero sin precio por cantidad');

    const abrir = (u, body) => api('POST', '/api/grupos', { token: u.token, body });
    const sumar = (u, id, cantidad, metodo = 'POST') => api(metodo, `/api/grupos/${id}/participacion`, { token: u.token, body: { cantidad } });

    // ------------------------------------------------ abrir
    let r = await abrir(prov, { ofertaId: oferta, cantidad: 10 });
    check('Un proveedor no abre compras en grupo → 403', r.status === 403, JSON.stringify(r.data));
    r = await abrir(e1, { ofertaId: sinEscalones, cantidad: 10 });
    check('Sin precio por cantidad → 400 (campo escalon)', r.status === 400 && r.data.campo === 'escalon', JSON.stringify(r.data));
    r = await abrir(e1, { ofertaId: oferta, escalon: 100, cantidad: 100 });
    check('Si ya llega solo a la meta → 400 (campo cantidad)', r.status === 400 && r.data.campo === 'cantidad', JSON.stringify(r.data));
    r = await abrir(e1, { ofertaId: oferta, escalon: 100, cantidad: 80 });
    check('Abrir pidiendo más del 70 % de la meta → 400', r.status === 400 && r.data.campo === 'cantidad' && /70/.test(r.data.message), JSON.stringify(r.data));
    r = await abrir(e1, { ofertaId: oferta, escalon: 100, cantidad: 30, dias: 7, radioKm: 30 });
    const grupoId = r.data.grupoId;
    check('Abrir → 201 y avisa a los talleres dentro del radio', r.status === 201 && grupoId > 0 && r.data.avisados >= 3, JSON.stringify(r.data));
    const avisoLejos = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'GrupoCerca'`, [lejos.id]);
    check('…pero no al taller de León (fuera de 30 km)', avisoLejos.length === 0);
    r = await abrir(e1, { ofertaId: oferta, escalon: 100, cantidad: 20 });
    check('Abrir otra de la misma publicación → 409', r.status === 409, JSON.stringify(r.data));

    // ------------------------------------------------ sumarse
    r = await sumar(lejos, grupoId, 10);
    check('Un taller fuera del radio no se suma → 403', r.status === 403, JSON.stringify(r.data));
    r = await sumar(e2, grupoId, 40);
    check('Sumarse → lleva 70 de 100, sin lograr', r.status === 200 && r.data.lleva === 70 && r.data.talleres === 2 && r.data.lograda === false, JSON.stringify(r.data));
    r = await api('GET', '/api/grupos', { token: e3.token });
    const visto = Array.isArray(r.data) ? r.data.find((g) => g.grupoId === grupoId) : null;
    check('Los demás lo ven con el avance, sin saber quiénes participan', visto?.lleva === 70 && visto.miCantidad === null && !('participantes' in visto), JSON.stringify(visto));
    r = await sumar(e3, grupoId, 71);
    check('Sumarse con más del 70 % de la meta → 400', r.status === 400 && r.data.campo === 'cantidad', JSON.stringify(r.data));
    await q(`UPDATE ofertas SET cantidad_disponible = 120 WHERE oferta_id = $1`, [oferta]);
    r = await sumar(e3, grupoId, 60);
    check('La suma no pasa de lo disponible (120) → 409', r.status === 409, JSON.stringify(r.data));
    await q(`UPDATE ofertas SET cantidad_disponible = 150 WHERE oferta_id = $1`, [oferta]);
    r = await sumar(e2, grupoId, 45, 'PATCH');
    check('Cambiar mi cantidad → lleva 75', r.status === 200 && r.data.lleva === 75 && r.data.miCantidad === 45, JSON.stringify(r.data));

    // ------------------------------------------------ dos que completan la meta a la vez
    const [a, b] = await Promise.all([sumar(e3, grupoId, 30), sumar(e4, grupoId, 30)]);
    const logradas = [a, b].filter((x) => x.status === 200 && x.data.lograda);
    check('Dos que completan la meta a la vez: se logra una sola vez', logradas.length === 1, JSON.stringify([a.status, a.data?.lograda, b.status, b.data?.lograda]));
    const tratos = await q(`SELECT emprendedor_id, cantidad, precio_unitario, estado_trato FROM tratos_cerrados WHERE compra_grupo_id = $1`, [grupoId]);
    const participantes = (await q(`SELECT count(*)::int AS n FROM compras_grupo_participantes WHERE grupo_id = $1`, [grupoId]))[0].n;
    check('Una solicitud por participante, al precio de la meta (C$ 40) y Pendiente',
        tratos.length === participantes && tratos.every((t) => Number(t.precio_unitario) === 40 && t.EstadoTrato === 'Pendiente'), JSON.stringify(tratos));
    const estado = (await q(`SELECT estado FROM compras_grupo WHERE grupo_id = $1`, [grupoId]))[0].Estado;
    check('El grupo queda Lograda', estado === 'Lograda', estado);
    const avisoProv = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'GrupoLogradoProveedor'`, [prov.id]);
    check('El proveedor recibe el aviso de la compra en grupo', avisoProv.length === 1);
    r = await sumar(e2, grupoId, 10, 'PATCH');
    check('Después de lograda ya no se cambia → 409', r.status === 409, JSON.stringify(r.data));

    // ------------------------------------------------ vencer sin llegar
    r = await abrir(e2, { ofertaId: oferta, escalon: 100, cantidad: 10 });
    const vencido = r.data.grupoId;
    await q(`UPDATE compras_grupo SET vence_en = now() - interval '1 minute' WHERE grupo_id = $1`, [vencido]);
    const cron = await fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    const g2 = (await q(`SELECT estado FROM compras_grupo WHERE grupo_id = $1`, [vencido]))[0].Estado;
    const tratosVencido = await q(`SELECT 1 FROM tratos_cerrados WHERE compra_grupo_id = $1`, [vencido]);
    check('La corrida de cada hora la cierra Vencida, sin solicitudes', cron.gruposCerrados >= 1 && g2 === 'Vencida' && tratosVencido.length === 0, JSON.stringify({ cron: cron.gruposCerrados, g2 }));

    // ------------------------------------------------ publicación borrada
    const otra = await publicar('Cuero que se va a borrar', { escalones: [{ desde: 60, precio: 45 }] });
    r = await abrir(e3, { ofertaId: otra, escalon: 60, cantidad: 10 });
    const deBorrada = r.data.grupoId;
    await sumar(e4, deBorrada, 10);
    r = await api('DELETE', `/api/ofertas/${otra}`, { token: prov.token });
    const avisoBorrada = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'GrupoCerrado' AND referencia_id = $2`, [e4.id, deBorrada]);
    check('Al borrar la publicación se cancela el grupo y se avisa a los participantes', r.status === 200 && avisoBorrada.length === 1, JSON.stringify(r.data));

    // ------------------------------------------------ salir y cancelar
    const tercera = await publicar('Cuero para salir', { escalones: [{ desde: 80, precio: 42 }] });
    r = await abrir(e1, { ofertaId: tercera, escalon: 80, cantidad: 10 });
    const deSalir = r.data.grupoId;
    await sumar(e2, deSalir, 10);
    r = await api('DELETE', `/api/grupos/${deSalir}/participacion`, { token: e2.token });
    check('Salir del grupo → 200', r.status === 200, JSON.stringify(r.data));
    r = await api('DELETE', `/api/grupos/${deSalir}/participacion`, { token: e1.token });
    check('Quien lo abrió no sale (lo cancela) → 409', r.status === 409, JSON.stringify(r.data));
    r = await api('DELETE', `/api/grupos/${deSalir}`, { token: e2.token });
    check('Otro no lo cancela → 403', r.status === 403, JSON.stringify(r.data));
    r = await api('DELETE', `/api/grupos/${deSalir}`, { token: e1.token });
    check('Quien lo abrió lo cancela → 200', r.status === 200, JSON.stringify(r.data));

    // ------------------------------------------------ subasta con pujas
    const enSubasta = await publicar('Cuero en subasta y en grupo', { escalones: [{ desde: 100, precio: 40 }], subasta: true });
    r = await abrir(e1, { ofertaId: enSubasta, escalon: 100, cantidad: 10 });
    const deSubasta = r.data.grupoId;
    check('Con la subasta sin pujas se puede abrir el grupo', r.status === 201, JSON.stringify(r.data));
    const subastaId = (await q(`SELECT subasta_id FROM subastas WHERE oferta_id = $1`, [enSubasta]))[0].SubastaID;
    r = await api('POST', '/api/pujas', { token: e2.token, body: { subastaId, montoPuja: 1000 } });
    const trasPuja = (await q(`SELECT estado FROM compras_grupo WHERE grupo_id = $1`, [deSubasta]))[0].Estado;
    const avisoPuja = await q(`SELECT 1 FROM notificaciones WHERE usuario_id = $1 AND tipo = 'GrupoCerrado' AND referencia_id = $2`, [e1.id, deSubasta]);
    check('La primera puja cancela el grupo abierto y avisa', r.status === 200 && trasPuja === 'Cancelada' && avisoPuja.length === 1, JSON.stringify([r.status, trasPuja, avisoPuja.length]));
    r = await abrir(e3, { ofertaId: enSubasta, escalon: 100, cantidad: 10 });
    check('Con pujas ya no se abren grupos → 409', r.status === 409 && /pujas/.test(r.data.message), JSON.stringify(r.data));

    // ------------------------------------------------ mis datos
    r = await api('GET', '/api/cuenta/datos', { token: e2.token });
    const datos = r.data?.datos ?? r.data;
    check('Mis datos incluye mis compras en grupo', Array.isArray(datos?.comprasEnGrupo) && datos.comprasEnGrupo.length >= 2, JSON.stringify(datos?.comprasEnGrupo)?.slice(0, 200));
}
