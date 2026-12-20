// 61. Inventario del taller (lib/inventario.ts): las compras completadas se suman solas (una vez por
// trato, convirtiendo la unidad), lo fabricado se descuenta sin bajar de 0 y la calculadora muestra
// lo que falta
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, B, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('61. Inventario del taller');
    const clave = bcrypt.hashSync('Clave123', 4);
    const crear = async (correo, rol, nombre) => {
        const { insertId: id } = await q(
            `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
             VALUES ($1, $2, $3, 'Activo', true, $4, now()) RETURNING usuario_id`,
            [correo, clave, rol, VERSION_LEGAL]
        );
        await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id)
                 VALUES ($1, $2, '88880000', (SELECT departamento_id FROM departamentos WHERE nombre_departamento = 'Managua'))`, [id, nombre]);
        if (rol === 'Proveedor') await q(`INSERT INTO proveedores (usuario_id, nombre_comercial) VALUES ($1, $2)`, [id, nombre]);
        else await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)`, [id, nombre]);
        const { data } = await ctx.login(correo, 'Clave123');
        return { id, token: data.token };
    };
    const prov = await crear('inv.prov@prueba.com', 'Proveedor', 'Suelas Inventario');
    const emp = await crear('inv.emp@prueba.com', 'Emprendedor', 'Taller Inventario');
    const categoria = async (patron) => (await q(`SELECT categoria_id FROM categorias_materiales WHERE nombre_categoria ILIKE $1 LIMIT 1`, [patron]))[0].CategoriaID;
    const publicar = async (titulo, categoriaId, unidad) =>
        (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 10, unidad, categoriaId, subasta: false } })).data.ofertaId;
    const estado = (u, id, nuevo) => api('PUT', `/api/tratos/${id}/estado`, { token: u.token, body: { estado: nuevo } });
    const inventario = async () => (await api('GET', '/api/inventario', { token: emp.token })).data;
    const tengo = async (m) => (await inventario()).materiales.find((x) => x.material === m).cantidad;
    // Compra directa de punta a punta: solicitar, aceptar y completar (lo pide el proveedor)
    const comprarYAceptar = async (ofertaId, cantidad) => {
        const r = await api('POST', `/api/ofertas/${ofertaId}/compra`, { token: emp.token, body: { cantidad } });
        const tratoId = r.data.tratoId;
        await estado(prov, tratoId, 'EnProceso');
        await estado(prov, tratoId, 'Completado');
        return tratoId;
    };

    // ------------------------------------------------ permisos y lectura
    let r = await api('GET', '/api/inventario');
    check('Sin sesión → 401', r.status === 401, JSON.stringify(r.data));
    r = await api('GET', '/api/inventario', { token: prov.token });
    check('Un proveedor no tiene inventario → 403', r.status === 403, JSON.stringify(r.data));
    r = await api('GET', '/api/inventario', { token: emp.token });
    check('Cuenta nueva: los 9 materiales en 0', r.status === 200 && r.data.materiales.length === 9 && r.data.materiales.every((m) => m.cantidad === 0 && m.minimo === null), JSON.stringify(r.data).slice(0, 200));

    // ------------------------------------------------ a mano
    r = await api('PUT', '/api/inventario/suela', { token: emp.token, body: { cantidad: 10, minimo: 30 } });
    const suela = r.data?.materiales?.find((m) => m.material === 'suela');
    check('Anotar 10 pares de suelas con mínimo 30', r.status === 200 && suela.cantidad === 10 && suela.minimo === 30, JSON.stringify(suela));
    check('…queda el movimiento «Ajuste» +10', r.data.movimientos[0]?.motivo === 'Ajuste' && r.data.movimientos[0]?.cambio === 10, JSON.stringify(r.data.movimientos[0]));
    r = await api('PUT', '/api/inventario/naves', { token: emp.token, body: { cantidad: 1 } });
    check('Un material que no está en la lista → 404', r.status === 404, JSON.stringify(r.data));
    r = await api('PUT', '/api/inventario/suela', { token: emp.token, body: { cantidad: -1 } });
    check('Cantidad negativa → 400', r.status === 400, JSON.stringify(r.data));
    r = await api('PUT', '/api/inventario/suela', { token: emp.token, body: {} });
    check('Sin cantidad ni mínimo → 400', r.status === 400, JSON.stringify(r.data));

    // ------------------------------------------------ compras completadas
    const ofertaSuelas = await publicar('Suelas inventario por docena', await categoria('Suelas%'), 'docena');
    const trato1 = await comprarYAceptar(ofertaSuelas, 2);
    check('Pedir completar todavía no suma (falta que confirme el comprador)', (await tengo('suela')) === 10);
    r = await estado(emp, trato1, 'Completado');
    check('Al confirmar, 2 docenas = 24 pares se suman solos (10 + 24 = 34)', r.status === 200 && (await tengo('suela')) === 34, JSON.stringify(r.data));
    const movTrato = await q(`SELECT count(*)::int AS n FROM inventario_movimientos WHERE trato_id = $1`, [trato1]);
    check('…con un solo movimiento «Compra» para ese trato', movTrato[0].n === 1, JSON.stringify(movTrato));
    r = await estado(emp, trato1, 'Completado');
    check('Confirmar otra vez no suma de nuevo', r.status !== 200 && (await tengo('suela')) === 34, `${r.status} ${JSON.stringify(r.data)}`);
    const mov = (await inventario()).movimientos[0];
    check('El movimiento dice a qué proveedor se compró', mov.motivo === 'Compra' && mov.proveedor === 'Suelas Inventario', JSON.stringify(mov));

    // Unidad que no se puede convertir: no se suma
    const ofertaHilo = await publicar('Hilo inventario por carrete', await categoria('Hilo%'), 'carrete');
    const trato2 = await comprarYAceptar(ofertaHilo, 3);
    await estado(emp, trato2, 'Completado');
    check('Hilo «por carrete»: el trato se completa pero no se suma', (await tengo('hilo')) === 0);

    // Se completa solo a los 7 días (corrida de cada hora): también se suma
    const trato3 = await comprarYAceptar(ofertaSuelas, 1);
    await q(`UPDATE tratos_cerrados SET completado_pedido_en = now() - interval '7 days 1 minute' WHERE trato_id = $1`, [trato3]);
    await fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } });
    check('Completado solo por la corrida de cada hora: +12 pares (46)', (await tengo('suela')) === 46);

    // ------------------------------------------------ calculadora
    r = await api('POST', '/api/calculadora', { token: emp.token, body: { items: [{ producto: 'botas', cantidad: 10 }] } });
    const s = r.data.materiales.find((m) => m.material === 'suela');
    const c = r.data.materiales.find((m) => m.material === 'cuero');
    check('Calculadora con inventario: suelas «tengo 46, falta 0» y sin opciones', r.data.conInventario === true && s.tengo === 46 && s.falta === 0 && s.opciones.length === 0, JSON.stringify(s));
    check('…el cuero que no tengo: falta todo', c.tengo === 0 && c.falta === c.cantidad, JSON.stringify({ tengo: c.tengo, falta: c.falta, cantidad: c.cantidad }));
    check('…sin sesión no hay inventario', (await api('POST', '/api/calculadora', { body: { items: [{ producto: 'botas', cantidad: 10 }] } })).data.conInventario === false);

    // ------------------------------------------------ ya lo fabriqué
    r = await api('POST', '/api/inventario/fabricado', { token: emp.token, body: { items: [{ producto: 'botas', cantidad: 10 }] } });
    check('Fabricar 10 pares de botas resta 10 pares de suelas (36)', r.status === 200 && r.data.materiales.find((m) => m.material === 'suela').cantidad === 36, JSON.stringify(r.data.descontado));
    r = await api('POST', '/api/inventario/fabricado', { token: emp.token, body: { items: [{ producto: 'botas', cantidad: 100 }] } });
    check('Fabricar más de lo que hay deja 0, nunca negativo', r.status === 200 && r.data.materiales.every((m) => m.cantidad >= 0) && r.data.materiales.find((m) => m.material === 'suela').cantidad === 0, JSON.stringify(r.data.materiales.map((m) => m.cantidad)));
    r = await api('POST', '/api/inventario/fabricado', { token: prov.token, body: { items: [{ producto: 'botas', cantidad: 1 }] } });
    check('Un proveedor no puede descontar → 403', r.status === 403);

    r = await api('GET', '/api/cuenta/datos', { token: emp.token });
    const datos = r.data?.datos ?? r.data;
    check('Mis datos incluye el inventario y sus movimientos', Array.isArray(datos?.inventario) && datos.movimientosDeInventario?.length >= 4, JSON.stringify(datos?.inventario)?.slice(0, 150));
}
