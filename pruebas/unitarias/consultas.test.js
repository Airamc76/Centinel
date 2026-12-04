import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarEnlace } from '../../ext/src/analizar.js';
import { consultar, DNS_SEGURO, nombresConsultables, RDAP } from '../../ext/src/consultas.js';
import { detectarReputacion } from '../../ext/src/detectores/reputacion.js';
import { datos } from './datos.js';

const original = globalThis.fetch;
let pedidos;
let respuestas;

beforeEach(() => {
  pedidos = [];
  respuestas = {};
  const memoria = {};
  globalThis.chrome = {
    storage: { session: { get: async (k) => ({ [k]: memoria[k] }), set: async (v) => Object.assign(memoria, v) } },
  };
  globalThis.fetch = async (url, opciones) => {
    pedidos.push({ url, opciones });
    const [estado, cuerpo] = respuestas[url.startsWith(DNS_SEGURO) ? 'dns' : 'rdap'] ?? [200, {}];
    return { ok: estado < 400, status: estado, json: async () => cuerpo };
  };
});
afterEach(() => {
  globalThis.fetch = original;
  delete globalThis.chrome;
});

const BLOQUEO = [200, { Answer: [{ data: '0.0.0.0' }], Comment: ['EDE(16): Censored'] }];
const AHORA = Date.parse('2026-12-04T12:00:00Z');

test('no se consulta nada sobre redes internas, direcciones IP ni marcas conocidas', async () => {
  for (const url of ['http://localhost:4200/', 'http://192.168.0.1/', 'http://93.184.216.34/', 'https://www.paypal.com/signin', 'http://servidor.local/']) {
    assert.equal(await consultar(url, datos), null, url);
  }
  assert.equal(pedidos.length, 0);
});

test('solo salen los nombres: ni la ruta, ni los parámetros, ni cookies', async () => {
  await consultar('https://acceso.sitio-raro.com/clave?correo=ana%40ejemplo.com', datos);
  assert.deepEqual(pedidos.map((p) => p.url).sort(), [`${RDAP}sitio-raro.com`, `${DNS_SEGURO}?name=acceso.sitio-raro.com&type=A`].sort());
  for (const { opciones } of pedidos) {
    assert.equal(opciones.credentials, 'omit');
    assert.equal(opciones.referrerPolicy, 'no-referrer');
  }
});

test('en un servicio compartido no se pregunta la antigüedad', () => {
  assert.deepEqual(nombresConsultables('https://alguien.weebly.com/', datos), { host: 'alguien.weebly.com', dominio: null });
});

test('las respuestas se recuerdan', async () => {
  await consultar('https://sitio-raro.com/', datos);
  await consultar('https://sitio-raro.com/otra', datos);
  assert.equal(pedidos.length, 2);
});

test('solo cuenta como bloqueo la respuesta censurada', async () => {
  respuestas.dns = BLOQUEO;
  assert.equal((await consultar('https://uno-raro.com/', datos)).bloqueado, true);
  respuestas.dns = [200, { Answer: [{ data: '0.0.0.0' }] }];
  assert.equal((await consultar('https://dos-raro.com/', datos)).bloqueado, false);
});

test('si un servicio falla, se anota y no se recuerda el fallo', async () => {
  respuestas.rdap = [429, {}];
  assert.deepEqual((await consultar('https://tres-raro.com/', datos)).fallidas, ['la antigüedad del dominio']);
  respuestas.rdap = [200, { events: [{ eventAction: 'registration', eventDate: '2026-11-30T00:00:00Z' }] }];
  assert.equal((await consultar('https://tres-raro.com/', datos)).creado, '2026-11-30T00:00:00Z');
});

test('un bloqueo del DNS lleva a "Alto" y un dominio nuevo suma', () => {
  const consultas = { host: 'sitio-raro.com', dominio: 'sitio-raro.com', bloqueado: true, creado: null, fallidas: [] };
  const r = analizarEnlace('https://sitio-raro.com/', datos, { consultas });
  assert.deepEqual(r.senales.map((s) => s.id), ['bloqueado-por-dns']);
  assert.equal(r.nivel.id, 'alto');
  assert.equal(r.solidez, 'solida');

  const nuevo = detectarReputacion({ ...consultas, bloqueado: false, creado: '2026-11-30T12:00:00Z' }, AHORA);
  assert.deepEqual([nuevo[0].id, nuevo[0].peso, nuevo[0].evidencia.antiguedad], ['dominio-nuevo', 20, '4 días']);
});

test('un dominio antiguo, sin fecha o con fecha futura no suma', () => {
  for (const creado of ['2010-01-01', null, 'no es fecha', '2030-01-01']) {
    assert.deepEqual(detectarReputacion({ bloqueado: false, creado }, AHORA), [], String(creado));
  }
});

test('el resultado informa qué se consultó y qué falló', () => {
  const r = analizarEnlace('https://sitio-raro.com/', datos, { consultas: { bloqueado: false, creado: null, dominio: 'sitio-raro.com', fallidas: ['la antigüedad del dominio'] } });
  assert.deepEqual(r.enLinea, { consultadas: ['el DNS de seguridad'], fallidas: ['la antigüedad del dominio'] });
  assert.equal(analizarEnlace('https://sitio-raro.com/', datos).enLinea, null);
});
