// 50. Volver a pedir: en GET /api/tratos, una compra directa completada dice si se puede pedir otra vez
// (volverAPedir) o por qué no.
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('50. Volver a pedir');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('repetir.prov@prueba.com', 'Proveedor', 'Curtiembre Repetida');
    const comp = await crear('repetir.comp@prueba.com', 'Emprendedor', 'Taller Repetido');
    const [{ CategoriaID: categoriaId }] = await q(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    r = await api('POST', '/api/ofertas', { token: prov.token, body: { titulo: 'Hilo encerado', unidad: 'por rollo', precio: 50, categoriaId, subasta: false } });
    const ofertaId = r.data.ofertaId;
    const estado = (u, id, e) => api('PUT', `/api/tratos/${id}/estado`, { token: u.token, body: { estado: e } });
    const delTrato = async (u, id) => (await api('GET', '/api/tratos', { token: u.token })).data.find((t) => t.id === id);

    r = await api('POST', `/api/ofertas/${ofertaId}/compra`, { token: comp.token, body: { cantidad: 4 } });
    const tratoId = r.data.tratoId;
    check('Una solicitud pendiente no ofrece volver a pedir', (await delTrato(comp, tratoId))?.volverAPedir === null);
    await estado(prov, tratoId, 'EnProceso');
    await estado(comp, tratoId, 'Completado');
    await estado(prov, tratoId, 'Completado'); // lo confirma la otra parte
    let t = await delTrato(comp, tratoId);
    check('Compra completada: se puede volver a pedir, con su publicación y cantidad', t?.volverAPedir === 'si' && t.origenId === ofertaId && t.cantidad === 4, JSON.stringify(t));
    check('…el proveedor no ve esa opción', (await delTrato(prov, tratoId))?.volverAPedir === null);

    r = await api('POST', `/api/ofertas/${ofertaId}/compra`, { token: comp.token, body: { cantidad: 4 } });
    const otra = r.data.tratoId;
    check('Con otra solicitud abierta: «abierta»', r.status === 201 && (await delTrato(comp, tratoId))?.volverAPedir === 'abierta');
    await estado(comp, otra, 'Cancelado');

    await q(`UPDATE ofertas SET agotada = true WHERE oferta_id = $1`, [ofertaId]);
    check('Agotada: «agotada»', (await delTrato(comp, tratoId))?.volverAPedir === 'agotada');
    await q(`UPDATE ofertas SET agotada = false WHERE oferta_id = $1`, [ofertaId]);
    check('Vuelve a venderse: «si» otra vez', (await delTrato(comp, tratoId))?.volverAPedir === 'si');

    await q(`UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1`, [prov.id]);
    check('Proveedor suspendido: «no-disponible»', (await delTrato(comp, tratoId))?.volverAPedir === 'no-disponible');
    await q(`UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1`, [prov.id]);

    r = await api('DELETE', `/api/ofertas/${ofertaId}`, { token: prov.token });
    t = await delTrato(comp, tratoId);
    check('Publicación borrada: «no-disponible» (el trato sigue)', r.status === 200 && t?.volverAPedir === 'no-disponible', JSON.stringify(t));
}
