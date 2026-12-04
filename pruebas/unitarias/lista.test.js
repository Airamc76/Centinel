import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarEnlace, analizarPagina } from '../../ext/src/analizar.js';
import { enlacesDeInvestigacion } from '../../ext/src/investigar.js';
import { crearIndice, enIndice } from '../../ext/src/lista-amenazas.js';
import { datos } from './datos.js';

const indice = crearIndice(`# comentario
Estafa-Reportada.com\r
sitio.paginas-raras.net

<script>alert(1)</script>
mercadolibre.com.ar
pastebin.com
`);
const lista = { fecha: '2026-12-04T10:00:00Z', contiene: (nombre) => enIndice(indice, nombre) };
const ids = (r) => r.senales.map((s) => s.id);

test('el índice solo guarda nombres de dominio', () => {
  assert.equal(indice.length, 4);
  assert.equal(enIndice(indice, 'estafa-reportada.com'), true);
  assert.equal(enIndice(indice, 'otra-cosa.com'), false);
});

test('un dominio de la lista queda en "Alto" con evidencia moderada', () => {
  const r = analizarEnlace('https://estafa-reportada.com/ingreso', datos, { lista });
  assert.deepEqual(ids(r), ['en-lista-de-phishing']);
  assert.equal(r.nivel.id, 'alto');
  assert.equal(r.solidez, 'moderada');
  assert.equal(r.senales[0].evidencia.listaDescargada, '4 de diciembre de 2026');
});

test('un dominio listado incluye sus subdominios; un subdominio listado no condena al dominio', () => {
  assert.deepEqual(ids(analizarEnlace('https://acceso.estafa-reportada.com/', datos, { lista })), ['en-lista-de-phishing']);
  assert.deepEqual(ids(analizarEnlace('https://sitio.paginas-raras.net/', datos, { lista })), ['en-lista-de-phishing']);
  assert.deepEqual(ids(analizarEnlace('https://otro.paginas-raras.net/', datos, { lista })), []);
});

test('las marcas, las plataformas compartidas y los dominios de confianza no se marcan por la lista', () => {
  for (const url of ['https://www.mercadolibre.com.ar/', 'https://pastebin.com/abc']) {
    assert.deepEqual(ids(analizarEnlace(url, datos, { lista })), [], url);
  }
  const propio = analizarEnlace('https://estafa-reportada.com/', datos, { lista, dominiosConfianza: ['estafa-reportada.com'] });
  assert.deepEqual(ids(propio), []);
});

test('la página también se compara con la lista, y sin lista no hay señal', () => {
  const pagina = { url: 'https://estafa-reportada.com/', formularios: [{ accion: '', campos: [{ tipo: 'password' }] }] };
  assert.ok(ids(analizarPagina(pagina, datos, { lista })).includes('en-lista-de-phishing'));
  assert.ok(!ids(analizarPagina(pagina, datos)).includes('en-lista-de-phishing'));
});

test('las marcas agregadas se reconocen en direcciones y no marcan sus sitios', () => {
  assert.ok(ids(analizarEnlace('https://bradesco-acesso.com/', datos)).includes('combosquatting'));
  for (const url of ['https://banco.bradesco/', 'https://www.amazon.it/', 'https://www.xfinity.com/', 'https://allegro.pl/']) {
    assert.deepEqual(ids(analizarEnlace(url, datos)), [], url);
  }
});

test('los enlaces de investigación solo llevan el dominio', () => {
  const r = enlacesDeInvestigacion('https://acceso.sitio-raro.com/ruta?correo=ana%40ejemplo.com');
  assert.equal(r.host, 'acceso.sitio-raro.com');
  assert.equal(r.enlaces.length, 6);
  for (const { url } of r.enlaces) {
    assert.match(url, /^https:\/\//);
    assert.doesNotMatch(url, /ruta|correo|ana/);
  }
  assert.ok(enlacesDeInvestigacion('http://93.184.216.34/').enlaces.some((e) => e.nombre === 'AbuseIPDB'));
});

test('no se ofrece investigar nombres ni direcciones internas', () => {
  for (const url of ['http://localhost:4200/', 'http://192.168.0.1/', 'http://servidor/', 'http://panel.empresa.local/', 'http://[::1]/']) {
    assert.equal(enlacesDeInvestigacion(url), null, url);
  }
});
