// 58. Calculadora de materiales (lib/calculadora.ts y lib/calculadora-reglas.ts): cuánto material
// hace falta, las publicaciones del mercado para cada uno y el precio por cantidad aplicado
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('58. Calculadora de materiales');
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
    const prov = await crear('calc.prov@prueba.com', 'Proveedor', 'Curtiembre Calculadora');
    const emp = await crear('calc.emp@prueba.com', 'Emprendedor', 'Taller Calculadora');
    const categoria = async (patron) => (await q(`SELECT categoria_id FROM categorias_materiales WHERE nombre_categoria ILIKE $1 LIMIT 1`, [patron]))[0].CategoriaID;
    const publicar = async (titulo, categoriaId, precio, unidad, extra = {}) =>
        (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio, unidad, categoriaId, subasta: false, ...extra } })).data;

    // Más barato que cualquier otro cuero de las secciones anteriores: así queda entre las 3 opciones
    const cuero = await publicar('Cuero calculadora 1.8 mm', await categoria('Cuero Bovino%'), 3, 'pie²', { escalones: [{ desde: 50, precio: 2 }] });
    const ofertaCuero = cuero.ofertaId;

    // ------------------------------------------------ errores
    let r = await api('POST', '/api/calculadora', { body: {} });
    check('Sin productos → 400', r.status === 400, JSON.stringify(r.data));
    r = await api('POST', '/api/calculadora', { body: { items: [{ producto: 'naves', cantidad: 1 }] } });
    check('Un producto que no está en la tabla → 400', r.status === 400, JSON.stringify(r.data));
    r = await api('POST', '/api/calculadora', { body: { items: [{ producto: 'botas', cantidad: 0 }] } });
    check('Cantidad 0 → 400', r.status === 400, JSON.stringify(r.data));

    // ------------------------------------------------ sin sesión: cantidades y precio por cantidad
    r = await api('POST', '/api/calculadora', { body: { items: [{ producto: 'botas', cantidad: 10 }] } });
    const de = (m) => r.data.materiales?.find((x) => x.material === m);
    check('Sin sesión responde 200 y sin distancias', r.status === 200 && r.data.conDistancia === false, JSON.stringify(r.data).slice(0, 300));
    check('10 pares de botas: 57.5 pie² de cuero (5 × 10 + 15 %) y 10 pares de suelas', de('cuero')?.cantidad === 57.5 && de('suela')?.cantidad === 10, JSON.stringify([de('cuero'), de('suela')]));
    const opcion = de('cuero')?.opciones?.find((o) => o.ofertaId === ofertaCuero);
    check('El cuero publicado aparece con el precio por cantidad (desde 50 pie²: C$ 2)', opcion?.porVolumen === true && opcion.precioUnitario === 2 && opcion.subtotal === 57.5 * 2, JSON.stringify(de('cuero')?.opciones));
    check('Las opciones de cada material van de la más barata a la más cara (sin sesión)', (de('cuero')?.opciones ?? []).filter((o) => o.subtotal !== null).every((o, i, a) => i === 0 || a[i - 1].subtotal <= o.subtotal), JSON.stringify(de('cuero')?.opciones));
    check('El total estimado suma la primera opción comparable de cada material', r.data.totalEstimado >= (opcion?.subtotal ?? Infinity), String(r.data.totalEstimado));

    // ------------------------------------------------ ajustes y sesión
    r = await api('POST', '/api/calculadora', { body: { items: [{ producto: 'botas', cantidad: 10 }], ajustes: { 'botas.cuero': 4 } } });
    check('Con el ajuste de 4 pie² por par el cuero baja a 46 pie²', r.data.materiales?.find((x) => x.material === 'cuero')?.cantidad === 46, JSON.stringify(r.data.materiales?.[0]));
    r = await api('POST', '/api/calculadora', { token: emp.token, body: { items: [{ producto: 'cartera', cantidad: 5 }] } });
    check('Con sesión responde con distancias', r.status === 200 && r.data.conDistancia === true, JSON.stringify(r.data).slice(0, 200));
    r = await api('POST', '/api/calculadora', { token: prov.token, body: { items: [{ producto: 'botas', cantidad: 10 }] } });
    check('A quien publica no le muestra sus propias publicaciones', !r.data.materiales?.some((m) => m.opciones.some((o) => o.ofertaId === ofertaCuero)), '');

    // ------------------------------------------------ Kan (texto libre)
    r = await api('POST', '/api/calculadora/interpretar', { body: { texto: '50 pares de botas' } });
    check('Interpretar sin sesión → 401', r.status === 401, JSON.stringify(r.data));
    r = await api('POST', '/api/calculadora/interpretar', { token: emp.token, body: { texto: '   ' } });
    check('Interpretar sin texto → 400', r.status === 400, JSON.stringify(r.data));
}
