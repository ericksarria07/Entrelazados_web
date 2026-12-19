// 15. Límites de intentos
// Límites de web/lib/limites.ts: los contadores viven en la tabla limites_uso de Postgres.
// Portada de backend/pruebas/pruebas_api.js (Express + MySQL) a Next.js + Postgres.
// Las llamadas a la API no cambian: el JSON que esperan es el contrato que usan las páginas.
import { B, api, check, q, seccion } from '../contexto.mjs';

export default async function correr(ctx) {
    let r;
    seccion('15. Límites de intentos');
    const hasta429 = async (peticion, maximo) => {
        for (let i = 1; i <= maximo; i++) {
            const resp = await peticion(i);
            if (resp.status === 429) return { intentos: i, resp };
        }
        return { intentos: null, resp: null };
    };
    // Un correo distinto en cada intento: así lo frena el límite por IP, no el de la cuenta
    let limite = await hasta429((i) => ctx.login(`noexiste${i}@prueba.com`, 'Equivocada1'), 40);
    check('Login: tras varios intentos fallidos responde 429', limite.intentos !== null && limite.intentos <= 31, `intentos=${limite.intentos}`);
    check('…con un mensaje claro y cuánto esperar', limite.resp && /Demasiados intentos fallidos/.test(limite.resp.data.message) && limite.resp.data.reintentarEnSegundos > 0, JSON.stringify(limite.resp && limite.resp.data));
    r = await ctx.login('emp1@prueba.com', 'Clave123');
    check('…y mientras dure el bloqueo tampoco deja probar más contraseñas', r.status === 429);

    // Límite por cuenta (LIMITE_LOGIN_CUENTA=6 en las pruebas): frena a quien prueba contraseñas
    // contra un mismo correo desde muchas IPs. Cada intento llega desde una IP distinta.
    const desde = (ip, email, password) => api('POST', '/api/login', { headers: { 'x-real-ip': ip }, body: { email, password } });
    await ctx.reg('bloqueo.cuenta@prueba.com', 'Emprendedor');
    await q(`UPDATE usuarios SET correo_verificado = true WHERE correo_electronico = 'bloqueo.cuenta@prueba.com'`);
    const fallos = [];
    for (let i = 1; i <= 6; i++) fallos.push((await desde(`10.20.0.${i}`, 'bloqueo.cuenta@prueba.com', 'Equivocada1')).status);
    r = await desde('10.20.0.7', 'bloqueo.cuenta@prueba.com', 'Clave123');
    check('Login por cuenta: 6 contraseñas equivocadas desde 6 IPs y la 7.ª IP, aun con la contraseña correcta → 429', fallos.every((x) => x === 401) && r.status === 429 && /Demasiados intentos fallidos/.test(r.data?.message), JSON.stringify([fallos, r]));
    const fallosFalsa = [];
    for (let i = 1; i <= 6; i++) fallosFalsa.push((await desde(`10.21.0.${i}`, 'nadie.bloqueo@prueba.com', 'Equivocada1')).status);
    const falsa = await desde('10.21.0.7', 'nadie.bloqueo@prueba.com', 'Equivocada1');
    check('…un correo que no existe responde igual (no revela qué cuentas existen)', fallosFalsa.every((x) => x === 401) && falsa.status === 429 && falsa.data?.message === r.data?.message, JSON.stringify([fallosFalsa, falsa]));
    r = await desde('10.20.0.8', 'emp1@prueba.com', 'Clave123');
    check('…el bloqueo es por cuenta: otra cuenta entra sin problema', r.status === 200, JSON.stringify(r));
    r = await desde('10.20.0.9', 'Bloqueo.Cuenta@Prueba.com', 'Clave123');
    check('…mayúsculas en el correo no lo esquivan', r.status === 429, JSON.stringify(r));
    const claves = await q(`SELECT clave FROM limites_uso WHERE clave LIKE 'loginCuenta:%'`);
    check('…y el correo no queda guardado en los contadores (solo un hash)', claves.length >= 2 && claves.every((c) => !String(c.clave ?? c.Clave).includes('@')), JSON.stringify(claves));

    // Intentos a la vez: el intento se aparta antes de revisar la contraseña, así no se cuela ninguno de más
    const cuantos = (rs, status) => rs.filter((x) => x.status === status).length;
    const aLaVez = (n, peticion) => Promise.all(Array.from({ length: n }, (_, i) => peticion(i)));
    let juntos = await aLaVez(20, (i) => desde(`10.22.0.${i + 1}`, 'nadie.rafaga@prueba.com', 'Equivocada1'));
    check('Login por cuenta: de 20 contraseñas equivocadas a la vez se prueban 6 y 14 → 429', cuantos(juntos, 401) === 6 && cuantos(juntos, 429) === 14, juntos.map((x) => x.status).join(','));
    juntos = await aLaVez(40, (i) => desde('10.23.0.1', `rafaga${i}@prueba.com`, 'Equivocada1'));
    check('Login por IP: de 40 intentos equivocados a la vez se prueban 30 y 10 → 429', cuantos(juntos, 401) === 30 && cuantos(juntos, 429) === 10, juntos.map((x) => x.status).join(','));
    juntos = await aLaVez(5, () => desde('10.24.0.1', 'emp1@prueba.com', 'Clave123'));
    const gastados = await q(`SELECT cuenta FROM limites_uso WHERE clave = 'login:10.24.0.1'`);
    check('…y 5 entradas correctas a la vez entran todas y no gastan el límite', cuantos(juntos, 200) === 5 && gastados.length === 1 && gastados[0].cuenta === 0, JSON.stringify([juntos.map((x) => x.status), gastados]));
    await q(`DELETE FROM limites_uso WHERE clave = $1`, [`clave:u${ctx.e1.id}`]);
    juntos = await aLaVez(15, () => api('PUT', '/api/cuenta/contrasena', { token: ctx.e1.token, body: { actual: 'Equivocada1', nueva: 'OtraClave123' } }));
    check('Cambiar la contraseña: de 15 equivocadas a la vez se prueban 5 y 10 → 429', cuantos(juntos, 403) === 5 && cuantos(juntos, 429) === 10, juntos.map((x) => x.status).join(','));

    limite = await hasta429(() => api('POST', '/api/chat/ia', { token: ctx.e1.token, body: { mensajeUsuario: 'hola' } }), 15);
    check('Kan: más de 10 preguntas por minuto del mismo usuario → 429', limite.intentos !== null && limite.intentos <= 11, `intentos=${limite.intentos}`);
    r = await api('POST', '/api/chat/ia', { token: ctx.admin.token, body: { mensajeUsuario: 'hola' } });
    check('…el límite de Kan es por usuario: otro usuario sigue pudiendo preguntar', r.status === 200);
    const [fila] = await q(`SELECT cuenta, vence > now() AS abierta FROM limites_uso WHERE clave = $1`, [`kanMinuto:u${ctx.e1.id}`]);
    check('…el contador queda en la base (todas las instancias de Vercel cuentan juntas)', fila && fila.cuenta >= 11 && fila.abierta, JSON.stringify(fila));
    // 12 preguntas a la vez del admin, desde un contador en cero: la suma es atómica, pasan exactamente 10
    await q(`DELETE FROM limites_uso WHERE clave = $1`, [`kanMinuto:u${ctx.admin.id}`]);
    const rafaga = await Promise.all(Array.from({ length: 12 }, () => api('POST', '/api/chat/ia', { token: ctx.admin.token, body: { mensajeUsuario: 'hola' } })));
    const pasaron = rafaga.filter((x) => x.status === 200).length;
    check('…con 12 preguntas a la vez no se cuela ninguna de más (pasan 10 de 12)', pasaron === 10 && rafaga.every((x) => [200, 429].includes(x.status)), `pasaron=${pasaron} ${rafaga.map((x) => x.status).join(',')}`);

    // Chat: 20 por minuto; los mensajes que no son válidos no cuentan
    await q(`DELETE FROM limites_uso WHERE clave = $1`, [`chat:u${ctx.e1.id}`]);
    const escribir = (texto) => api('POST', '/api/chat/enviar', { token: ctx.e1.token, body: { destinatarioId: ctx.admin.id, texto } });
    await escribir('   ');
    limite = await hasta429((i) => escribir(`mensaje seguido ${i}`), 25);
    check('Chat: pasan 20 mensajes en un minuto y el 21 → 429', limite.intentos === 21 && /muy rápido/.test(limite.resp.data.message), `intentos=${limite.intentos}`);
    const [{ n: guardados }] = await q(`SELECT count(*)::int AS n FROM mensajes_chat WHERE remitente_id = $1 AND contenido_texto LIKE 'mensaje seguido %'`, [ctx.e1.id]);
    check('…y el que se pasó no se guarda', guardados === 20, String(guardados));

    limite = await hasta429((i) => ctx.reg(`masivo${i}@prueba.com`, 'Emprendedor'), 50);
    check('Registro: crear cuentas sin parar desde la misma IP → 429', limite.intentos !== null, `intentos=${limite.intentos}`);

    // El cron diario borra los contadores vencidos
    await q(`INSERT INTO limites_uso (clave, cuenta, vence) VALUES ('login:vencido-de-prueba', 3, now() - interval '1 hour')`);
    const cron = await fetch(B + '/api/cron/cerrar-subastas', { headers: { Authorization: 'Bearer secreto-cron-pruebas' } }).then(async (x) => ({ status: x.status, data: await x.json() }));
    const quedan = await q(`SELECT 1 FROM limites_uso WHERE clave = 'login:vencido-de-prueba'`);
    check('El cron diario borra los contadores vencidos (y deja los abiertos)', cron.status === 200 && cron.data.limitesBorrados >= 1 && quedan.length === 0 && (await q(`SELECT 1 FROM limites_uso WHERE clave = $1`, [`kanMinuto:u${ctx.e1.id}`])).length === 1, JSON.stringify(cron));
}
