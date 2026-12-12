// 49. Precio por volumen (lib/volumen-reglas.ts): hasta 3 escalones por publicación, y la compra
// directa usa el precio de la cantidad pedida.
import { B, api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('49. Precio por volumen');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('volumen.prov@prueba.com', 'Proveedor', 'Curtiembre Volumen');
    const otro = await crear('volumen.otro@prueba.com', 'Proveedor', 'Curtiembre Ajena Volumen');
    const e1 = await crear('volumen.e1@prueba.com', 'Emprendedor', 'Taller Volumen Uno');
    const e2 = await crear('volumen.e2@prueba.com', 'Emprendedor', 'Taller Volumen Dos');
    const [{ CategoriaID: categoriaId }] = await q(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    const base = { titulo: 'Cuero por volumen', unidad: 'por pie²', precio: 100, categoriaId, subasta: false };
    const publicar = (body) => api('POST', '/api/ofertas', { token: prov.token, body: { ...base, ...body } });
    const guardados = async (id) => (await q(`SELECT escalones_precio FROM ofertas WHERE oferta_id = $1`, [id]))[0].EscalonesPrecio;

    // ---------- Publicar
    r = await publicar({ escalones: [{ desde: 10, precio: 100 }] });
    check('Un escalón igual al precio normal → 400 (campo escalones)', r.status === 400 && r.data.campo === 'escalones', JSON.stringify(r.data));
    r = await publicar({ escalones: [{ desde: 10, precio: 90 }, { desde: 50, precio: 95 }] });
    check('Más caro al comprar más → 400', r.status === 400);
    r = await publicar({ escalones: [1, 2, 3, 4].map((n) => ({ desde: n * 10, precio: 100 - n * 5 })) });
    check('Más de 3 escalones → 400', r.status === 400);
    r = await publicar({ escalones: [{ desde: 1, precio: 90 }] });
    check('Desde 1 unidad → 400', r.status === 400);
    r = await publicar({ escalones: '[{"desde":50,"precio":80},{"desde":10,"precio":90}]' });
    const ofertaId = r.data.ofertaId;
    check('Publicar con 2 escalones (como texto JSON, en desorden)', r.status === 200 && !!ofertaId, JSON.stringify(r.data));
    check('…se guardan ordenados por cantidad', JSON.stringify(await guardados(ofertaId)) === JSON.stringify([{ desde: 10, precio: 90 }, { desde: 50, precio: 80 }]), JSON.stringify(await guardados(ofertaId)));
    r = await publicar({ titulo: 'Cuero sin volumen' });
    check('Sin escalones queda []', r.status === 200 && JSON.stringify(await guardados(r.data.ofertaId)) === '[]');

    // ---------- Lista y página
    r = await api('GET', `/api/ofertas?id=${ofertaId}`);
    check('La lista pública trae EscalonesPrecio', r.status === 200 && JSON.stringify(r.data[0]?.EscalonesPrecio) === JSON.stringify([{ desde: 10, precio: 90 }, { desde: 50, precio: 80 }]), JSON.stringify(r.data[0]?.EscalonesPrecio));
    const pagina = await fetch(`${B}/publicacion/${ofertaId}`);
    const html = (await pagina.text()).replace(/<!-- -->/g, '');
    check('La página de la publicación muestra el precio por cantidad', pagina.status === 200 && /Desde 50 \(por pie²\)/.test(html), String(pagina.status));

    // ---------- Compra directa
    const comprar = (u, body) => api('POST', `/api/ofertas/${ofertaId}/compra`, { token: u.token, body });
    r = await comprar(e1, { cantidad: 5, precioVisto: 100, precioUnitarioVisto: 100 });
    let t = (await q(`SELECT precio_unitario, monto_total FROM tratos_cerrados WHERE trato_id = $1`, [r.data.tratoId]))[0];
    check('5 unidades: precio normal (C$100 c/u, total C$500)', r.status === 201 && Number(t.precio_unitario) === 100 && Number(t.MontoTotal) === 500, JSON.stringify(r.data));
    r = await comprar(e2, { cantidad: 60, precioVisto: 100, precioUnitarioVisto: 90 });
    check('60 unidades viendo el precio de 10 → 409 con los escalones', r.status === 409 && Array.isArray(r.data.escalones) && r.data.precio === 100, JSON.stringify(r.data));
    r = await comprar(e2, { cantidad: 60, precioVisto: 100, precioUnitarioVisto: 80 });
    t = (await q(`SELECT precio_unitario, monto_total FROM tratos_cerrados WHERE trato_id = $1`, [r.data.tratoId]))[0];
    check('60 unidades: precio desde 50 (C$80 c/u, total C$4800)', r.status === 201 && Number(t.precio_unitario) === 80 && Number(t.MontoTotal) === 4800, JSON.stringify(r.data));
    const aviso = (await q(`SELECT contenido_texto FROM mensajes_chat WHERE remitente_id = $1 AND destinatario_id = $2 ORDER BY mensaje_id DESC LIMIT 1`, [e2.id, prov.id]))[0];
    check('…y el mensaje al proveedor dice el precio por cantidad', /Precio por cantidad: C\$80\.00 c\/u \(desde 50\)/.test(aviso?.ContenidoTexto), aviso?.ContenidoTexto);

    // ---------- Editar
    const editar = (u, body) => api('PUT', `/api/ofertas/${ofertaId}`, { token: u.token, body: { ...base, ...body } });
    r = await editar(otro, { escalones: [] });
    check('Otro proveedor no edita los escalones → 404', r.status === 404);
    r = await editar(prov, { precio: 85 });
    check('Bajar el precio por debajo de un escalón sin cambiarlos → 400', r.status === 400 && r.data.campo === 'escalones', JSON.stringify(r.data));
    r = await editar(prov, { precio: 120 });
    check('Sin el campo, los escalones quedan como estaban', r.status === 200 && (await guardados(ofertaId)).length === 2, JSON.stringify(r.data));
    r = await editar(prov, { precio: 120, escalones: [{ desde: 100, precio: 70 }] });
    check('Cambiarlos por uno nuevo', r.status === 200 && JSON.stringify(await guardados(ofertaId)) === JSON.stringify([{ desde: 100, precio: 70 }]));
    r = await editar(prov, { precio: 120, escalones: '[]' });
    check('Quitarlos', r.status === 200 && JSON.stringify(await guardados(ofertaId)) === '[]');
}
