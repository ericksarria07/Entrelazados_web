// 41. Página pública de cada publicación (/publicacion/ID): se abre sin sesión, trae lo que
// leen WhatsApp y Google, sale en el sitemap y no muestra las de cuentas suspendidas.
import { B, api, check, seccion, q } from '../contexto.mjs';

const meta = (html, propiedad) => html.match(new RegExp(`<meta (?:property|name)="${propiedad}" content="([^"]*)"`))?.[1];
const pagina = async (ruta, cookie) => {
    const r = await fetch(B + ruta, cookie ? { headers: { Cookie: cookie } } : {});
    return { status: r.status, cuerpo: await r.text() };
};

export default async function correr(ctx) {
    let r;
    seccion('41. Página de cada publicación');
    const correo = 'pagina.prov@prueba.com';
    await ctx.reg(correo, 'Proveedor', { nombre: 'Curtiembre Página' });
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = $1`, [correo]);
    const { data } = await ctx.login(correo, 'Clave123');
    const [{ UsuarioID: provId }] = await q(`SELECT usuario_id FROM usuarios WHERE correo_electronico = $1`, [correo]);
    const titulo = 'Cuero <b>graso</b> & firme';
    const { ofertaId } = (await api('POST', '/api/ofertas', {
        token: data.token,
        body: { titulo, precio: 320.5, unidad: 'por pie²', categoriaId: 1, subasta: false, descripcion: 'Ideal para botas de trabajo.', cantidadDisponible: '25' },
    })).data;

    r = await pagina(`/publicacion/${ofertaId}`);
    check('Se abre sin sesión con el título, el precio y lo que queda',
        r.status === 200 && r.cuerpo.includes('Cuero &lt;b&gt;graso&lt;/b&gt; &amp; firme') && r.cuerpo.includes('320.50') && r.cuerpo.includes('Quedan') && !r.cuerpo.includes('<b>graso</b>'),
        String(r.status));
    check('…con og:title, descripción y dirección canónica',
        /graso/.test(meta(r.cuerpo, 'og:title') ?? '') && /Ideal para botas/.test(meta(r.cuerpo, 'description') ?? '') && r.cuerpo.includes(`/publicacion/${ofertaId}"`),
        meta(r.cuerpo, 'og:title'));
    check('…y sin sesión ofrece entrar y volver aquí', r.cuerpo.includes(`/login?volver=%2Fpublicacion%2F${ofertaId}`));

    r = await pagina(`/publicacion/${ofertaId}`, `sesion=${ctx.e1.token}`);
    check('Una emprendedora con sesión ve «Solicitar compra» que abre la compra en el Mercado', r.cuerpo.includes(`/mercado?oferta=${ofertaId}&amp;comprar=1`));
    r = await pagina(`/publicacion/${ofertaId}`, `sesion=${data.token}`);
    check('Su proveedor ve «Editar en el Mercado» y no el botón de compra', r.cuerpo.includes('Editar en el Mercado') && !r.cuerpo.includes('comprar=1'));

    r = await pagina(`/sitemap.xml`);
    check('Sale en el sitemap', r.cuerpo.includes(`/publicacion/${ofertaId}</loc>`));
    r = await pagina(`/robots.txt`);
    check('robots.txt deja leer las publicaciones', r.cuerpo.includes('Allow: /publicacion/'));

    await q("UPDATE usuarios SET estado_cuenta = 'Suspendido' WHERE usuario_id = $1", [provId]);
    try {
        r = await pagina(`/publicacion/${ofertaId}`);
        check('Con el proveedor suspendido no se muestra y no se indexa',
            r.cuerpo.includes('Publicación no disponible') && !r.cuerpo.includes('graso') && meta(r.cuerpo, 'robots')?.includes('noindex'), meta(r.cuerpo, 'robots'));
        check('…ni sale en el sitemap', !(await pagina('/sitemap.xml')).cuerpo.includes(`/publicacion/${ofertaId}</loc>`));
    } finally {
        await q("UPDATE usuarios SET estado_cuenta = 'Activo' WHERE usuario_id = $1", [provId]);
    }
    r = await pagina('/publicacion/999999999');
    check('Una que no existe muestra el aviso', r.cuerpo.includes('Publicación no disponible'));
    r = await pagina('/publicacion/abc');
    check('Un id que no es número también', r.cuerpo.includes('Publicación no disponible'));
}
