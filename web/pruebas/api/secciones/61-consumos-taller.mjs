// 60. Consumos del taller (lib/consumos-taller.ts): lo que cada cuenta usa de cada material en la
// calculadora se guarda (solo lo distinto del ejemplo) y se reemplaza por producto
import bcrypt from 'bcryptjs';
import { VERSION_LEGAL } from '../../../lib/legal.ts';
import { api, check, seccion, q } from '../contexto.mjs';

export default async function correr(ctx) {
    seccion('60. Consumos del taller');
    const correo = 'consumos.emp@prueba.com';
    const { insertId: id } = await q(
        `INSERT INTO usuarios (correo_electronico, contrasena_hash, tipo_rol, estado_cuenta, correo_verificado, terminos_version, terminos_aceptados_en)
         VALUES ($1, $2, 'Emprendedor', 'Activo', true, $3, now()) RETURNING usuario_id`,
        [correo, bcrypt.hashSync('Clave123', 4), VERSION_LEGAL]
    );
    await q(`INSERT INTO perfiles_usuarios (usuario_id, nombre_razon_social, telefono_whatsapp, departamento_id)
             VALUES ($1, 'Taller Consumos', '88880000', (SELECT departamento_id FROM departamentos WHERE nombre_departamento = 'Managua'))`, [id]);
    await q(`INSERT INTO emprendedores (usuario_id, nombre_marca) VALUES ($1, 'Taller Consumos')`, [id]);
    const { data } = await ctx.login(correo, 'Clave123');
    const token = data.token;
    const filas = async () => q(`SELECT producto, material, cantidad FROM consumos_taller WHERE usuario_id = $1 ORDER BY producto, material`, [id]);

    let r = await api('GET', '/api/calculadora/consumos');
    check('Sin sesión no se pueden ver → 401', r.status === 401, JSON.stringify(r.data));
    r = await api('PUT', '/api/calculadora/consumos', { body: { ajustes: { 'botas.cuero': 4 } } });
    check('Sin sesión no se pueden guardar → 401', r.status === 401, JSON.stringify(r.data));

    r = await api('GET', '/api/calculadora/consumos', { token });
    check('Cuenta nueva: nada guardado', r.status === 200 && Object.keys(r.data.ajustes).length === 0, JSON.stringify(r.data));

    // botas.hilo = 8 es igual al ejemplo: no se guarda. Lo que no está en la tabla se ignora.
    r = await api('PUT', '/api/calculadora/consumos', {
        token,
        body: { ajustes: { 'botas.cuero': 4.6, 'botas.hilo': 8, 'cartera.forro': 3, 'botas.cierres': 2, 'naves.cuero': 1, 'botas.forro': 5000 } },
    });
    check('Guardar → 200 con lo distinto del ejemplo', r.status === 200 && r.data.ajustes['botas.cuero'] === 4.6 && r.data.ajustes['cartera.forro'] === 3 && Object.keys(r.data.ajustes).length === 2, JSON.stringify(r.data));
    let guardadas = await filas();
    check('En la base: solo botas.cuero y cartera.forro', guardadas.length === 2, JSON.stringify(guardadas));

    // Volver al ejemplo en botas: se borra lo de botas y la cartera queda igual
    r = await api('PUT', '/api/calculadora/consumos', { token, body: { ajustes: { 'botas.cuero': 5, 'botas.forro': 3 } } });
    check('Volver al ejemplo en botas lo borra', r.status === 200 && !('botas.cuero' in r.data.ajustes) && r.data.ajustes['cartera.forro'] === 3, JSON.stringify(r.data));
    guardadas = await filas();
    check('La cartera no se tocó', guardadas.length === 1 && guardadas[0].producto === 'cartera', JSON.stringify(guardadas));

    // La calculadora usa los consumos que se le mandan: 10 carteras con 3 pie² de forro → 34.5 pie²
    r = await api('POST', '/api/calculadora', { token, body: { items: [{ producto: 'cartera', cantidad: 10 }], ajustes: { 'cartera.forro': 3 } } });
    const forro = r.data?.materiales?.find((m) => m.material === 'forro');
    check('Calcular con lo del taller: 10 × 3 × 1.15 = 34.5 pie²', forro?.cantidad === 34.5, JSON.stringify(forro));

    r = await api('GET', '/api/cuenta/datos', { token });
    const datos = r.data?.datos ?? r.data;
    check('Mis datos incluye mis consumos de la calculadora', Array.isArray(datos?.consumosCalculadora) && datos.consumosCalculadora.length === 1, JSON.stringify(datos?.consumosCalculadora));
}
