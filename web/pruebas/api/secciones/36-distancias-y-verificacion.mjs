// 35. Distancias por carretera e insignia de proveedor verificado
import { api, check, seccion, q } from '../contexto.mjs';

const MANAGUA = { lat: 12.1364, lng: -86.2514 };
const LEON = { lat: 12.4379, lng: -86.878 };
const MAIZ = { lat: 12.1667, lng: -83.0333 };

export default async function correr(ctx) {
    let r;
    const { rutas } = ctx;
    seccion('35. Distancias por carretera y proveedores verificados');

    // Cuentas propias de esta sección, para no depender de las ubicaciones de las demás
    const crear = async (correo, rol, nombre, deptoId) => {
        await ctx.reg(correo, rol, { nombre, deptoId });
        await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
        const { data } = await ctx.login(correo, 'Clave123');
        const [{ UsuarioID: id }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
        return { id, token: data.token, nombre };
    };
    r = await ctx.reg('narnia@prueba.com', 'Proveedor', { deptoId: 'Narnia' });
    check('Registrarse con un departamento que no existe → 400', r.status === 400 && /departamentos/.test(r.data.message), JSON.stringify(r));
    const prov = await crear('dist.prov@prueba.com', 'Proveedor', 'Curtiembre Distancia', 'leon');
    const deManagua = await crear('dist.managua@prueba.com', 'Emprendedor', 'Taller Managua', 'Managua');
    const deLeon = await crear('dist.leon@prueba.com', 'Emprendedor', 'Taller León', 'León');
    const [{ NombreDepartamento }] = await q(`SELECT d.nombre_departamento FROM perfiles_usuarios p JOIN departamentos d USING (departamento_id) WHERE p.usuario_id = $1`, [prov.id]);
    check('El registro guarda el nombre oficial del departamento ("leon" → "León")', NombreDepartamento === 'León', NombreDepartamento);

    r = await api('POST', '/api/ofertas', { token: prov.token, body: { titulo: 'Cuero de distancia', precio: 100, unidad: 'pie²', distancia: 1, categoriaId: 1 } });
    const ofertaId = r.data.ofertaId;
    const ver = async (token, extra = '') => (await api('GET', `/api/ofertas?pagina=1&id=${ofertaId}${extra}`, token ? { token } : {})).data;
    const ubicar = (u, ubicacion) => api('PUT', `/api/perfil/${u.id}`, { token: u.token, body: { nombre: u.nombre, telefono: '88887777', departamento: u === deManagua ? 'Managua' : 'León', ubicacion } });

    // ------------------------------------------------ sin punto: cabecera del departamento
    await q(`DELETE FROM rutas_calculadas`); // otras secciones ya midieron Managua–León
    rutas.pedidos.length = 0;
    let o = (await ver(deManagua.token)).datos[0];
    check('Desde Managua: km por carretera y minutos, marcada como aproximada', o.Distancia?.porCarretera === true && o.Distancia.km > 95 && o.Distancia.km < 102 && o.Distancia.minutos > 90 && o.Distancia.aproximada && !o.Distancia.miPuntoMarcado, JSON.stringify(o.Distancia));
    check('…el número que mandó el proveedor se ignora y ya no sale', o.DistanciaSimuladaKm === undefined);
    const enviado = JSON.stringify(rutas.pedidos);
    check('…al servicio de rutas solo van coordenadas (sin nombres ni correos)', rutas.pedidos.length === 1 && rutas.pedidos[0].llave === 'llave-de-pruebas' && !/Curtiembre|Taller|@/.test(enviado), enviado);
    await ver(deManagua.token);
    check('…la segunda vez sale de la caché, sin otro pedido', rutas.pedidos.length === 1, String(rutas.pedidos.length));
    o = (await ver(deLeon.token)).datos[0];
    check('La misma oferta desde León: mismo departamento, otra distancia', o.Distancia?.mismoDepartamento === true && o.Distancia.km === 0, JSON.stringify(o.Distancia));
    o = (await ver(null)).datos[0];
    check('Sin sesión: departamento del proveedor y sin distancia', o.Distancia === null && o.Departamento === 'León', JSON.stringify(o));
    o = (await ver(prov.token)).datos[0];
    check('El dueño no ve distancia a su propia oferta', o.Distancia === null);

    // ------------------------------------------------ filtro
    check('Filtro de 50 km: la ve quien está en León', (await ver(deLeon.token, '&maxKm=50')).total === 1);
    check('…y no quien está en Managua', (await ver(deManagua.token, '&maxKm=50')).total === 0);
    check('…que sí la ve con 150 km', (await ver(deManagua.token, '&maxKm=150')).total === 1);
    check('El dueño siempre ve la suya', (await ver(prov.token, '&maxKm=5')).total === 1);
    check('Sin sesión el filtro no aplica', (await ver(null, '&maxKm=5')).total === 1);

    // ------------------------------------------------ punto marcado
    for (const [caso, u] of [['fuera de Nicaragua', { lat: 9.93, lng: -84.08 }], ['texto', 'aquí'], ['sin longitud', { lat: 12.1 }]]) {
        r = await ubicar(deManagua, u);
        check(`Marcar un punto inválido (${caso}) → 400`, r.status === 400, JSON.stringify(r));
    }
    r = await ubicar(prov, { lat: LEON.lat + 0.05, lng: LEON.lng });
    check('El proveedor marca su punto y lo ve en su perfil', r.status === 200 && r.data.Latitud === 12.4879 && r.data.Longitud === -86.878, JSON.stringify(r.data));
    await ubicar(deManagua, MANAGUA);
    rutas.pedidos.length = 0;
    o = (await ver(deManagua.token)).datos[0];
    const pedido = JSON.stringify(rutas.pedidos);
    check('El punto de la otra persona se usa redondeado (~1 km); el propio, exacto', pedido.includes('[-86.88,12.49]') && !pedido.includes('12.4879') && pedido.includes('[-86.2514,12.1364]'), pedido);
    check('Con los dos puntos marcados la distancia ya no es aproximada', o.Distancia?.aproximada === false && o.Distancia.miPuntoMarcado && Number.isInteger(o.Distancia.km), JSON.stringify(o.Distancia));
    const publico = JSON.stringify([(await ver(deManagua.token)), (await api('GET', `/api/usuarios/${prov.id}/publico`)).data, (await api('GET', '/api/mapa/proveedores', { token: deManagua.token })).data]);
    check('Nadie más recibe el punto del proveedor (ofertas, perfil público y mapa)', !publico.includes('12.4879'));
    r = await api('PUT', `/api/perfil/${prov.id}`, { token: prov.token, body: { nombre: prov.nombre, telefono: '88887777', departamento: 'León' } });
    check('Editar el perfil sin mandar ubicación no borra el punto', r.data.Latitud === 12.4879, JSON.stringify(r.data));

    // ------------------------------------------------ favoritos
    await api('POST', `/api/favoritos/${ofertaId}`, { token: deManagua.token });
    r = await api('GET', '/api/favoritos', { token: deManagua.token });
    check('Los favoritos traen la misma distancia', r.data[0]?.Distancia?.km === o.Distancia.km, JSON.stringify(r.data));

    // ------------------------------------------------ sin camino y servicio caído
    await ubicar(deManagua, MAIZ);
    await ubicar(prov, MAIZ);
    await ubicar(deManagua, MANAGUA);
    o = (await ver(deManagua.token)).datos[0];
    check('Sin camino (Islas del Maíz): línea recta, dicho así', o.Distancia?.porCarretera === false && o.Distancia.minutos === null && o.Distancia.km > 300, JSON.stringify(o.Distancia));
    r = await ubicar(prov, null);
    check('Quitar el punto', r.status === 200 && r.data.Latitud === null && r.data.Longitud === null);
    rutas.fallar = true;
    await ubicar(deManagua, { lat: 12.2, lng: -86.3 });
    rutas.pedidos.length = 0;
    o = (await ver(deManagua.token)).datos[0];
    await ver(deManagua.token);
    check('Si el servicio falla, la lista responde con línea recta', o.Distancia?.porCarretera === false && o.Distancia.km > 50, JSON.stringify(o.Distancia));
    check('…y no se insiste en cada visita', rutas.pedidos.length === 1, String(rutas.pedidos.length));
    rutas.fallar = false;

    // ------------------------------------------------ límite de cambios (10 al día)
    let ultimo = 200;
    for (let i = 0; i < 12 && ultimo === 200; i++) ultimo = (await ubicar(deLeon, { lat: 12.4 + i / 100, lng: -86.8 })).status;
    check('Mover el punto demasiadas veces → 429', ultimo === 429, String(ultimo));

    // ------------------------------------------------ insignia de verificado
    check('Una oferta nueva no sale como verificada', (await ver(null)).datos[0].ProveedorVerificado === false);
    const verificar = (id, token, verificado) => api('PUT', `/api/admin/usuarios/${id}/verificacion`, { token, body: { verificado } });
    r = await verificar(prov.id, prov.token, true);
    check('Un proveedor no puede verificarse solo → 403', r.status === 403);
    r = await verificar(prov.id, ctx.admin.token, 'si');
    check('Sin true o false → 400', r.status === 400);
    r = await verificar(deLeon.id, ctx.admin.token, true);
    check('Verificar a un emprendedor → 400', r.status === 400);
    r = await verificar(999999, ctx.admin.token, true);
    check('Verificar a quien no existe → 404', r.status === 404);
    r = await verificar(prov.id, ctx.admin.token, true);
    check('El admin lo verifica y su oferta muestra la insignia', r.status === 200 && (await ver(null)).datos[0].ProveedorVerificado === true, JSON.stringify(r));
    r = await api('GET', '/api/admin/usuarios?pagina=1&buscar=dist.prov', { token: ctx.admin.token });
    check('…y aparece verificado en el panel', r.data.datos[0]?.ProveedorVerificado === true);
    await verificar(prov.id, ctx.admin.token, false);
    check('Al quitarla, la insignia desaparece', (await ver(null)).datos[0].ProveedorVerificado === false);
}
