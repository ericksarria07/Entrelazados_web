// 64. La primera página del Mercado sale armada del servidor (mercado/page.tsx), con los filtros de la
// dirección. Si el servicio de distancias tarda, la página sale igual y las ofertas las pide el navegador.
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, B, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('64. Mercado armado en el servidor');
    const clave = bcrypt.hashSync('Clave123', 4);
    const crear = async (correo, rol, nombre, version = VERSION_LEGAL) => {
        const { insertId: id } = await q(
            `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
             VALUES ($1, $2, $3, 'Activo', true, $4, now()) RETURNING usuario_id`,
            [correo, clave, rol, version]
        );
        await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id)
                 VALUES ($1, $2, '88880000', (SELECT departamento_id FROM departamentos WHERE nombre_departamento = 'Managua'))`, [id, nombre]);
        if (rol === 'Proveedor') await q(`INSERT INTO proveedores (usuario_id, nombre_comercial) VALUES ($1, $2)`, [id, nombre]);
        else await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, $2)`, [id, nombre]);
        return { id, token: (await ctx.login(correo, 'Clave123')).data.token };
    };
    const prov = await crear('mer.prov@prueba.com', 'Proveedor', 'Pieles Servidor');
    const emp = await crear('mer.emp@prueba.com', 'Emprendedor', 'Taller Servidor');
    const sinAceptar = await crear('mer.sin@prueba.com', 'Emprendedor', 'Taller Sin Aceptar', '2000-01-01');
    const publicar = async (titulo, categoriaId) =>
        (await api('POST', '/api/ofertas', { token: prov.token, body: { titulo, precio: 10, unidad: 'pie²', categoriaId, subasta: false } })).data.ofertaId;
    const uno = await publicar('Badana servidor uno', 1);
    await publicar('Badana servidor dos', 2);
    const ver = async (u, busqueda = '') => {
        const inicio = Date.now();
        const r = await fetch(`${B}/mercado${busqueda}`, { headers: { Cookie: `sesion=${u.token}` }, redirect: 'manual' });
        const html = await r.text();
        return { status: r.status, html, ms: Date.now() - inicio, tarjetas: (html.match(/<article class="listing-card"/g) ?? []).length };
    };

    let p = await ver(emp);
    check('La página trae las ofertas ya pintadas', p.status === 200 && p.tarjetas > 0 && p.html.includes('Badana servidor uno'), JSON.stringify([p.status, p.tarjetas]));
    p = await ver(emp, '?q=badana+servidor&categoria=2');
    check('…con el texto y la categoría de la dirección', p.tarjetas === 1 && p.html.includes('Badana servidor dos') && !p.html.includes('Badana servidor uno'), String(p.tarjetas));
    p = await ver(emp, `?oferta=${uno}`);
    check('…o solo la publicación del aviso', p.tarjetas === 1 && p.html.includes('Badana servidor uno'), String(p.tarjetas));
    p = await ver(sinAceptar);
    check('Sin aceptar los textos vigentes no trae ofertas', !p.html.includes('Badana servidor'), String(p.tarjetas));

    // Un punto nuevo: la distancia no está guardada y hay que pedirla al servicio, que tarda 3 s
    await q(`UPDATE perfiles_usuarios SET latitud = 11.4381, longitud = -85.8312 WHERE usuario_id = $1`, [emp.id]);
    ctx.rutas.pedidos.length = 0;
    ctx.rutas.demoraMs = 3000;
    try {
        p = await ver(emp, `?oferta=${uno}`);
        check('Con el servicio de distancias lento la página sale sin esperarlo', p.status === 200 && ctx.rutas.pedidos.length === 1 && p.tarjetas === 0 && p.ms < 2900, JSON.stringify([p.status, ctx.rutas.pedidos.length, p.tarjetas, p.ms]));
    } finally {
        ctx.rutas.demoraMs = 0;
    }
    await new Promise((r) => setTimeout(r, 2500)); // que termine el pedido lento antes de la próxima sección
}
