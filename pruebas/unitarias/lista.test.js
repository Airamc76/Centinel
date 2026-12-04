import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarEnlace, analizarPagina } from '../../ext/src/analizar.js';
import { enlacesDeInvestigacion } from '../../ext/src/investigar.js';
import { crearIndice, enIndice, estadoDeLista, FUENTES } from '../../ext/src/lista-amenazas.js';
import { textoAcotado } from '../../ext/src/red.js';
import { datos } from './datos.js';

const indice = crearIndice(`# comentario
Estafa-Reportada.com\r
sitio.paginas-raras.net

<script>alert(1)</script>
mercadolibre.com.ar
pastebin.com
`);
const fuenteDe = (...dominios) => {
  const propio = crearIndice(dominios.join('\n'));
  return { fecha: '2026-12-04T10:00:00Z', contiene: (nombre) => enIndice(propio, nombre) };
};
const lista = { fuentes: { phishing: { fecha: '2026-12-04T10:00:00Z', contiene: (nombre) => enIndice(indice, nombre) } } };
const varias = {
  fuentes: {
    phishing: fuenteDe('en-todas.com'),
    malware: fuenteDe('descargas-malas.com', 'en-todas.com'),
    amenazas: fuenteDe('sitio-turbio.com', 'en-todas.com', 'codigo-malo.com', 'paypal.com', 'pastebin.com'),
    estafas: fuenteDe('tienda-falsa.com'),
    publicidad: fuenteDe('anuncios-emergentes.com'),
    mineros: fuenteDe('minero-web.com'),
  },
};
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

test('cada lista tiene su señal, y un dominio repetido cuenta una sola vez', () => {
  const casos = { 'descargas-malas.com': 'en-lista-de-malware', 'sitio-turbio.com': 'en-lista-de-amenazas', 'tienda-falsa.com': 'en-lista-de-estafas' };
  for (const [dominio, id] of Object.entries(casos)) {
    assert.deepEqual(ids(analizarEnlace(`https://${dominio}/`, datos, { lista: varias })), [id], dominio);
  }
  const r = analizarEnlace('https://en-todas.com/', datos, { lista: varias });
  assert.deepEqual(ids(r), ['en-lista-de-malware']);
  assert.deepEqual(r.senales[0].evidencia.tambienEn, ['Phishing.Database', 'HaGeZi Threat Intelligence']);
});

const conRecursos = (recursos, extra = {}) => analizarPagina({ url: 'https://revista-de-ejemplo.com/', recursos, ...extra }, datos, { lista: varias });

test('cargar código de un dominio listado es una señal; una imagen no', () => {
  const r = conRecursos([{ url: 'https://cdn.codigo-malo.com/', tipo: 'script' }]);
  assert.deepEqual(ids(r), ['recurso-de-amenaza']);
  assert.equal(r.nivel.id, 'medio');
  assert.deepEqual(r.senales[0].evidencia.dominios, ['codigo-malo.com']);
  assert.deepEqual(ids(conRecursos([{ url: 'https://codigo-malo.com/', tipo: 'otro' }])), []);
  assert.deepEqual(ids(conRecursos([], { marcos: [{ src: 'https://codigo-malo.com/m' }] })), ['recurso-de-amenaza']);
});

test('no se marcan recursos propios, de marcas ni de plataformas compartidas', () => {
  const r = conRecursos([
    { url: 'https://paypal.com/', tipo: 'script' }, { url: 'https://pastebin.com/', tipo: 'script' },
    { url: 'https://revista-de-ejemplo.com/', tipo: 'script' },
  ]);
  assert.deepEqual(ids(r), []);
});

test('un minero cargado desde fuera suma; la publicidad emergente solo avisa', () => {
  assert.deepEqual(ids(conRecursos([{ url: 'https://minero-web.com/', tipo: 'script' }])), ['minero-de-criptomonedas']);
  const r = conRecursos([{ url: 'https://anuncios-emergentes.com/', tipo: 'script' }]);
  assert.equal(r.puntaje, 0);
  assert.deepEqual(r.avisos.map((a) => [a.id, a.dominios]), [['publicidad-emergente', ['anuncios-emergentes.com']]]);
});

test('las herramientas que graban la sesión se avisan sin necesidad de listas ni puntos', () => {
  const r = analizarPagina({ url: 'https://revista-de-ejemplo.com/', recursos: [{ url: 'https://script.hotjar.com/', tipo: 'script' }, { url: 'https://nohotjar.com/', tipo: 'script' }] }, datos);
  assert.equal(r.puntaje, 0);
  assert.deepEqual(r.avisos.map((a) => [a.id, a.dominios]), [['grabacion-de-sesion', ['hotjar.com']]]);
});

test('las listas aceptan el formato de archivo hosts y la configuración anterior se conserva', async () => {
  assert.equal(enIndice(crearIndice('# x\n0.0.0.0 minero-web.com\n127.0.0.1\totro.com'), 'minero-web.com'), true);
  globalThis.chrome = { storage: { local: { get: async () => ({ lista: { activa: true, fecha: '2026-12-04T00:00:00Z', cantidad: 5 } }) } } };
  assert.deepEqual(await estadoDeLista(), { activa: true, fuentes: { phishing: { fecha: '2026-12-04T00:00:00Z', cantidad: 5 } } });
  delete globalThis.chrome;
});

test('ninguna lista pide clave y todas llegan por HTTPS', () => {
  for (const f of FUENTES) {
    assert.match(f.url, /^https:\/\/(raw\.githubusercontent\.com|malware-filter\.gitlab\.io)\/[^?]*$/, f.id);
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

test('una descarga sin fin se corta al pasar el tope, sin juntarla entera en memoria', async () => {
  let enviados = 0;
  let cancelada = false;
  const respuesta = new Response(new ReadableStream({
    pull(c) {
      enviados++;
      c.enqueue(new Uint8Array(1024));
      if (enviados > 5000) c.close();
    },
    cancel() { cancelada = true; },
  }));
  await assert.rejects(textoAcotado(respuesta, 10 * 1024), /demasiado grande/);
  assert.ok(cancelada);
  assert.ok(enviados < 20, String(enviados));
  assert.equal(await textoAcotado(new Response('ejemplo.com\n'), 1024), 'ejemplo.com\n');
});
