// 62. Recordatorio de reposición (lib/reposicion.ts): la corrida de cada hora avisa por costumbre de
// compra y por inventario bajo el mínimo, una sola vez, y no si hay un pedido abierto de ese material
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, B, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('62. Recordatorio de reposición');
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
    const prov = await crear('repo.prov@prueba.com', 'Proveedor', 'Suelas Reposición');
    const costumbre = await crear('repo.costumbre@prueba.com', 'Emprendedor', 'Taller Costumbre');
    const ocupado = await crear('repo.ocupado@prueba.com', 'Emprendedor', 'Taller Ocupado');
    const minimo = await crear('repo.minimo@prueba.com', 'Emprendedor', 'Taller Mínimo');
    const categoriaSuelas = (await q(`SELECT categoria_id FROM categorias_materiales WHERE nombre_categoria ILIKE 'Suelas%' LIMIT 1`))[0].CategoriaID;
    const oferta = (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo: 'Suelas reposición', precio: 30, unidad: 'docena', categoriaId: categoriaSuelas, subasta: false } })).data.ofertaId;
    // Compras de suelas cada 30 días; la última hace 31
    const compra = (u, dias, estado = 'Completado') => q(
        `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total, cantidad, unidad_medida, precio_unitario, estado_trato, fecha_cierre)
         VALUES ($1, $2, 'Oferta', $3, 'Compra directa: Suelas reposición', 60, 2, 'docena', 30, $4, now() - make_interval(days => $5))`,
        [prov.id, u.id, oferta, estado, dias]
    );
    for (const dias of [91, 61, 31]) { await compra(costumbre, dias); await compra(ocupado, dias); }
    await compra(ocupado, 1, 'Pendiente'); // ya está pidiendo: no se le avisa
    const corrida = () => fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then((x) => x.json());
    const avisos = (u) => q(`SELECT titulo AS t, mensaje AS m, enlace AS e FROM notificaciones WHERE usuario_id = $1 AND tipo = 'Reposicion' ORDER BY notificacion_id`, [u.id]);

    // Inventario bajo el mínimo (sin compras de hilo)
    await api('PUT', '/api/inventario/hilo', { token: minimo.token, body: { cantidad: 5, minimo: 20 } });

    let r = await corrida();
    check('La corrida de cada hora informa los recordatorios', typeof r.recordatoriosReposicion === 'number' && r.recordatoriosReposicion >= 2, JSON.stringify(r));
    let lista = await avisos(costumbre);
    check('Costumbre: «¿Te toca pedir suelas?» cada ~30 días', lista.length === 1 && /Te toca pedir suelas/.test(lista[0].t) && /cada 30 días/.test(lista[0].m), JSON.stringify(lista));
    check('…lleva a «Volver a pedir» la misma publicación con la misma cantidad', lista[0]?.e === `/mercado?oferta=${oferta}&comprar=1&cantidad=2`, lista[0]?.e);
    check('Con un pedido abierto de suelas no se avisa', (await avisos(ocupado)).length === 0);
    lista = await avisos(minimo);
    check('Mínimo: «Te quedan 5 metros de hilo»', lista.length === 1 && lista[0].t === 'Te quedan 5 metros de hilo' && /mínimo es 20/.test(lista[0].m), JSON.stringify(lista));
    const marca = await q(`SELECT motivo FROM recordatorios_reposicion WHERE usuario_id = $1 AND material = 'suela'`, [costumbre.id]);
    check('Queda marcado (motivo Costumbre)', marca[0]?.motivo === 'Costumbre', JSON.stringify(marca));

    await corrida();
    await corrida();
    check('Otras corridas no repiten el aviso', (await avisos(costumbre)).length === 1 && (await avisos(minimo)).length === 1);

    // Pasó la semana: el mínimo puede avisar otra vez
    await q(`UPDATE recordatorios_reposicion SET avisado_en = now() - interval '8 days' WHERE usuario_id = $1`, [minimo.id]);
    await corrida();
    check('Pasada una semana, si sigue bajo el mínimo, avisa de nuevo', (await avisos(minimo)).length === 2);

    // Correo: se apaga en Mi perfil (la campana sigue)
    r = await api('PUT', '/api/cuenta/avisos', { token: minimo.token, body: { reposicionPorCorreo: false } });
    check('Apagar el correo de reposición → 200', r.status === 200 && r.data.reposicionPorCorreo === false, JSON.stringify(r.data));
    check('…queda guardado', (await q(`SELECT avisos_reposicion_correo AS a FROM usuarios WHERE usuario_id = $1`, [minimo.id]))[0].a === 0); // q() devuelve los booleanos como 0 y 1 (como MySQL)
    r = await api('PUT', '/api/cuenta/avisos', { token: minimo.token, body: {} });
    check('Sin decir qué aviso → 400', r.status === 400, JSON.stringify(r.data));

    r = await api('GET', '/api/cuenta/datos', { token: costumbre.token });
    const datos = r.data?.datos ?? r.data;
    check('Mis datos incluye los recordatorios y la preferencia de correo', datos?.recordatoriosDeReposicion?.length === 1 && JSON.stringify(datos ?? {}).includes('"avisosReposicionPorCorreo":true'), JSON.stringify(datos?.recordatoriosDeReposicion));
}
