// 51. Seguir a un proveedor (lib/seguimientos.ts): solo emprendedores, respeta los bloqueos, y al
// publicar el proveedor les llega un aviso (y no el de sus alertas por la misma publicación).
import { B, api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('51. Seguir a un proveedor');
    const crear = async (correo, rol, nombre) => {
        await ctx.reg(correo, rol, { nombre });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token };
    };
    const prov = await crear('seguir.prov@prueba.com', 'Proveedor', 'Curtiembre Seguida');
    const otroProv = await crear('seguir.otro@prueba.com', 'Proveedor', 'Curtiembre Que Sigue');
    const e1 = await crear('seguir.e1@prueba.com', 'Emprendedor', 'Taller Seguidor Uno');
    const e2 = await crear('seguir.e2@prueba.com', 'Emprendedor', 'Taller Seguidor Dos');
    const seguir = (u, id) => api('POST', `/api/seguimientos/${id}`, { token: u.token });
    const dejar = (u, id) => api('DELETE', `/api/seguimientos/${id}`, { token: u.token });
    const avisos = async (u, ofertaId) =>
        q(`SELECT tipo FROM notificaciones WHERE usuario_id = $1 AND referencia_id = $2 AND tipo IN ('ProveedorSeguidoPublico', 'AlertaBusqueda')`, [u.id, ofertaId]);
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const [{ CategoriaID: categoriaId }] = await q(`SELECT min(categoria_id) AS categoria_id FROM categorias_materiales`);
    const publicar = (titulo) => api('POST', '/api/ofertas', { token: prov.token, body: { titulo, unidad: 'por par', precio: 40, categoriaId, subasta: false } });

    // ---------- Seguir
    check('Sin sesión → 401', (await api('POST', `/api/seguimientos/${prov.id}`)).status === 401);
    check('Un proveedor no sigue → 403', (await seguir(otroProv, prov.id)).status === 403);
    check('Seguir a un emprendedor → 400', (await seguir(e1, e2.id)).status === 400);
    check('Seguirse a sí mismo → 400', (await seguir(e1, e1.id)).status === 400);
    check('Uno que no existe → 404', (await seguir(e1, 999999999)).status === 404);
    r = await seguir(e1, prov.id);
    check('Seguir a un proveedor → 201', r.status === 201 && r.data.nuevo === true && r.data.seguidores === 1, JSON.stringify(r.data));
    r = await seguir(e1, prov.id);
    check('Seguirlo otra vez → 200 (sin duplicar)', r.status === 200 && r.data.nuevo === false && r.data.seguidores === 1);
    r = await api('GET', '/api/seguimientos', { token: e1.token });
    check('Aparece en «Proveedores que sigo»', r.status === 200 && r.data.length === 1 && r.data[0].proveedorId === prov.id && r.data[0].nombre === 'Curtiembre Seguida', JSON.stringify(r.data));

    // ---------- Bloqueos
    await api('PUT', `/api/bloqueos/${e2.id}`, { token: prov.token });
    r = await seguir(e2, prov.id);
    check('Si el proveedor te bloqueó → 403', r.status === 403, JSON.stringify(r.data));
    await api('DELETE', `/api/bloqueos/${e2.id}`, { token: prov.token });
    check('Al desbloquear ya se puede', (await seguir(e2, prov.id)).status === 201);

    // ---------- Avisos al publicar
    // e2 tiene además una alerta que cumple la publicación: le llega un solo aviso, el de seguidor
    await api('POST', '/api/alertas', { token: e2.token, body: { palabraClave: 'Badana' } });
    // Un bloqueo después de seguir: no se le avisa
    await api('PUT', `/api/bloqueos/${prov.id}`, { token: e1.token });
    r = await publicar('Badana seguida');
    const primera = r.data.ofertaId;
    await esperar(1500);
    let a1 = await avisos(e1, primera);
    let a2 = await avisos(e2, primera);
    check('Quien bloqueó al proveedor no recibe el aviso', a1.length === 0, JSON.stringify(a1));
    check('Al seguidor le llega un solo aviso, de tipo ProveedorSeguidoPublico', a2.length === 1 && a2[0].Tipo === 'ProveedorSeguidoPublico', JSON.stringify(a2));
    await api('DELETE', `/api/bloqueos/${prov.id}`, { token: e1.token });
    r = await publicar('Suela seguida');
    await esperar(1500);
    a1 = await avisos(e1, r.data.ofertaId);
    a2 = await avisos(e2, r.data.ofertaId);
    check('Una segunda publicación también avisa en la campana', a1.length === 1 && a2.length === 1, JSON.stringify([a1, a2]));

    // ---------- Dejar de seguir y eliminar la cuenta
    r = await dejar(e2, prov.id);
    check('Dejar de seguir', r.status === 200 && r.data.borrado === true && r.data.seguidores === 1, JSON.stringify(r.data));
    r = await publicar('Hebilla sin seguidor');
    await esperar(1500);
    a2 = await avisos(e2, r.data.ofertaId);
    check('…y ya no le llegan avisos de seguidor', !a2.some((a) => a.Tipo === 'ProveedorSeguidoPublico'), JSON.stringify(a2));
    const descarga = await (await fetch(B + '/api/cuenta/datos', { headers: { Authorization: 'Bearer ' + e1.token } })).json();
    check('Descargar mis datos incluye los proveedores que sigo', descarga.proveedoresQueSigo?.[0]?.proveedor === 'Curtiembre Seguida', JSON.stringify(descarga.proveedoresQueSigo));
    r = await api('DELETE', '/api/cuenta', { token: e1.token, body: { contrasena: 'Clave123' } });
    const quedan = (await q(`SELECT count(*)::int n FROM seguimientos WHERE seguidor_id = $1`, [e1.id]))[0].n;
    check('Al eliminar la cuenta se borran sus seguimientos', r.status === 200 && quedan === 0, JSON.stringify(r.data));
}
