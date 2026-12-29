// Servicio de rutas simulado (misma forma que la matriz de openrouteservice) para probar las
// distancias sin llamar al real. La "carretera" mide 1.3 veces la línea recta a 60 km/h; a las
// Islas del Maíz (longitud mayor que -83.2) no hay camino y responde null.
import http from 'node:http';
import { metrosEnLineaRecta } from '../../lib/distancias-reglas.ts';

export const PUERTO_RUTAS = 3056;

export async function iniciarRutas() {
    const estado = { pedidos: [], fallar: false, demoraMs: 0, cerrar: () => servidor.close() };
    const servidor = http.createServer((req, res) => {
        let texto = '';
        req.on('data', (d) => (texto += d));
        req.on('end', () => {
            const cuerpo = JSON.parse(texto);
            estado.pedidos.push({ cuerpo, llave: req.headers.authorization });
            if (estado.fallar) return res.writeHead(503).end('{}');
            const puntos = cuerpo.locations.map(([lng, lat]) => ({ lat, lng }));
            const origen = puntos[Number(cuerpo.sources[0])];
            const metros = cuerpo.destinations.map((i) => puntos[Number(i)]).map((p) => (p.lng > -83.2 ? null : metrosEnLineaRecta(origen, p) * 1.3));
            res.writeHead(200, { 'Content-Type': 'application/json' });
            const respuesta = JSON.stringify({ distances: [metros], durations: [metros.map((m) => (m === null ? null : m / (60 / 3.6)))] });
            setTimeout(() => res.end(respuesta), estado.demoraMs);
        });
    });
    await new Promise((listo, error) => servidor.once('error', error).listen(PUERTO_RUTAS, '127.0.0.1', listo));
    return estado;
}
