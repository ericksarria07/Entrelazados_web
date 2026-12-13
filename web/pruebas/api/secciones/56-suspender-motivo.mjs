// 55. Suspender con motivo (lib/suspension.ts): el motivo es obligatorio, la persona lo ve al entrar
// y en la API, la suspensión temporal se levanta en la corrida de cada hora y reactivar borra el motivo.
import { B, api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('55. Suspender con motivo');
    const correo = 'suspendida@prueba.com';
    await ctx.reg(correo, 'Emprendedor', { nombre: 'Taller Suspendido' });
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
    const { data: sesion } = await ctx.login(correo, 'Clave123');
    const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
    const admin = { token: ctx.admin.token };
    const estado = (body, token = admin.token) => api('PUT', `/api/admin/usuarios/${id}/estado`, { token, body });
    const fila = async () => (await q(`SELECT estado_cuenta AS "e3", motivo_suspension AS "m1", suspendida_en AS "d1", suspendida_hasta AS "h1" FROM usuarios WHERE usuario_id = $1`, [id]))[0];
    const cron = () => fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    const motivo = 'Publicó cuero de procedencia dudosa';

    // ---------- Validación
    check('Quien no es admin no suspende → 403', (await estado({ nuevoEstado: 'Suspendido', motivo }, sesion.token)).status === 403);
    r = await estado({ nuevoEstado: 'Suspendido' });
    check('Suspender sin motivo → 400', r.status === 400 && /motivo/i.test(r.data.message) && r.data.campo === 'motivo', JSON.stringify(r.data));
    check('…ni con un motivo de menos de 10 caracteres → 400', (await estado({ nuevoEstado: 'Suspendido', motivo: 'Spam' })).status === 400);
    check('…ni con más de 90 días → 400', (await estado({ nuevoEstado: 'Suspendido', motivo, dias: 91 })).status === 400);
    check('Nada cambió con las peticiones rechazadas', (await fila()).e3 === 'Activo');

    // ---------- Suspensión temporal
    r = await estado({ nuevoEstado: 'Suspendido', motivo: `  ${motivo}  `, dias: 3 });
    let f = await fila();
    const tresDias = new Date(f.h1) - new Date(f.d1);
    check('Suspender 3 días responde 200 y dice hasta cuándo', r.status === 200 && /hasta el/.test(r.data.message), JSON.stringify(r.data));
    check('…guarda el motivo limpio, el inicio y el fin', f.e3 === 'Suspendido' && f.m1 === motivo && Math.abs(tresDias - 3 * 86400000) < 60000, JSON.stringify(f));
    r = await api('GET', '/api/chat/contactos', { token: sesion.token });
    check('Su sesión abierta recibe 403 con el motivo y la marca suspendida', r.status === 403 && r.data.suspendida === true && r.data.message.includes(motivo), JSON.stringify(r.data));
    r = await ctx.login(correo, 'Clave123');
    check('El login responde 403 con el motivo y la fecha de fin', r.status === 403 && r.data.message.includes(motivo) && /termina el .*2\d{3}/.test(r.data.message), JSON.stringify(r.data));
    r = await api('GET', `/api/admin/usuarios?buscar=${encodeURIComponent(correo)}`, { token: admin.token });
    check('La lista del panel muestra el motivo y hasta cuándo', r.status === 200 && r.data[0]?.MotivoSuspension === motivo && !!r.data[0]?.SuspendidaHasta, JSON.stringify(r.data[0]));

    // ---------- Vencida: ya no cuenta, y la corrida de cada hora la levanta
    await q(`UPDATE usuarios SET suspendida_hasta = now() - interval '1 minute' WHERE usuario_id = $1`, [id]);
    r = await ctx.login(correo, 'Clave123');
    check('Con la fecha de fin pasada ya puede entrar, aunque la corrida no haya pasado', r.status === 200, JSON.stringify(r.data));
    const corrida = await cron();
    f = await fila();
    check('La corrida de cada hora la levanta y borra el motivo', corrida.suspensionesLevantadas >= 1 && f.e3 === 'Activo' && f.m1 === null && f.d1 === null && f.h1 === null, JSON.stringify([corrida, f]));

    // ---------- Sin fecha de fin
    r = await estado({ nuevoEstado: 'Suspendido', motivo, dias: '' });
    check('Suspender sin días responde 200 y dice que no tiene fin', r.status === 200 && /sin fecha de fin/.test(r.data.message), JSON.stringify(r.data));
    r = await ctx.login(correo, 'Clave123');
    check('…el login dice que la suspensión no tiene fecha de fin', r.status === 403 && /no tiene fecha de fin/.test(r.data.message), JSON.stringify(r.data));
    await cron();
    check('…y la corrida no la levanta', (await fila()).e3 === 'Suspendido');

    // ---------- Reactivar
    r = await estado({ nuevoEstado: 'Activo' });
    f = await fila();
    check('Reactivar borra el motivo y las fechas', r.status === 200 && f.e3 === 'Activo' && f.m1 === null && f.d1 === null && f.h1 === null, JSON.stringify(f));
    const { status, data: nueva } = await ctx.login(correo, 'Clave123');
    check('…y vuelve a entrar', status === 200);
    await estado({ nuevoEstado: 'Suspendido', motivo, dias: 7 });
    await estado({ nuevoEstado: 'Inactivo' });
    f = await fila();
    check('Pasar a Inactivo también borra el motivo', f.e3 === 'Inactivo' && f.m1 === null && f.h1 === null, JSON.stringify(f));
    await estado({ nuevoEstado: 'Activo' });

    // ---------- Descargar mis datos
    const datos = await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + nueva.token } }).then((x) => x.json());
    check('Descargar mis datos incluye los campos de la suspensión', 'motivoSuspension' in datos.cuenta && 'suspendidaHasta' in datos.cuenta, JSON.stringify(datos.cuenta));
}
