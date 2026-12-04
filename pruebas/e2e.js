// Prueba en un Chromium real: abre cada página de ejemplo, extrae el DOM y la analiza.
// La red está simulada: solo se sirve el HTML local y todo lo demás se bloquea.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { analizarPagina } from '../ext/src/analizar.js';
import { extraerPagina, textoDelEnlace } from '../ext/src/extraer-pagina.js';
import { datos } from './unitarias/datos.js';

const leer = (ruta) => readFileSync(new URL(`./fixtures/${ruta}`, import.meta.url), 'utf8');
const casos = JSON.parse(leer('casos.json'));
const conFicticias = { ...datos, marcas: [...datos.marcas, ...JSON.parse(leer('marcas-ficticias.json'))] };

let navegador;
before(async () => { navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); });

async function extraer(url, html) {
  const contexto = await navegador.newContext();
  const direccion = new URL(url).href;
  await contexto.route('**/*', (ruta) => (ruta.request().url() === direccion
    ? ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: html })
    : ruta.abort()));
  const pagina = await contexto.newPage();
  await pagina.goto(direccion, { waitUntil: 'domcontentloaded' });
  const crudo = await pagina.evaluate(extraerPagina);
  await contexto.close();
  return crudo;
}

for (const caso of casos) {
  test(`${caso.nombre} → ${caso.nivel}`, async () => {
    const r = analizarPagina(await extraer(caso.url, leer(`paginas/${caso.nombre}.html`)), conFicticias);
    const obtenidas = r.senales.map((s) => s.id).sort();
    assert.deepEqual(obtenidas, [...caso.senales].sort(), `puntaje ${r.puntaje}`);
    assert.equal(r.nivel.id, caso.nivel, `puntaje ${r.puntaje}`);
    assert.equal(r.senales.reduce((t, s) => t + s.aporte, r.ajuste?.puntos ?? 0), r.puntaje);
  });
}

test('el extractor no ejecuta código de la página ni cambia el DOM', async () => {
  const html = '<title>x</title><form action="/a"><input type="password"></form><script>window.contador = 0;</script>';
  const contexto = await navegador.newContext();
  await contexto.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  const pagina = await contexto.newPage();
  await pagina.goto('https://sitio.example/');
  const antes = await pagina.content();
  await pagina.evaluate(extraerPagina);
  assert.equal(await pagina.content(), antes);
  await contexto.close();
});

test('el texto de un enlace repetido es el que parece una dirección', async () => {
  const contexto = await navegador.newContext();
  const html = '<a href="https://destino.example/x">Haz clic aquí</a><a href="https://destino.example/x">www.mi-banco.example</a>';
  await contexto.route('**/*', (ruta) => ruta.fulfill({ contentType: 'text/html', body: html }));
  const pagina = await contexto.newPage();
  await pagina.goto('https://sitio.example/');
  assert.equal(await pagina.evaluate(textoDelEnlace, 'https://destino.example/x'), 'www.mi-banco.example');
  await contexto.close();
});

test('una página enorme se analiza en menos de 3 segundos', async () => {
  const html = `<title>grande</title>${'<div><a href="/x">enlace de ejemplo.com</a><input name="a"><p>texto texto texto</p></div>'.repeat(8000)}`;
  const inicio = performance.now();
  const r = analizarPagina(await extraer('https://sitio-grande.example/', html), datos);
  assert.equal(r.analizable, true);
  assert.ok(performance.now() - inicio < 3000, `${Math.round(performance.now() - inicio)} ms`);
});
