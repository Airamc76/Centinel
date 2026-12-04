// Entradas armadas a propósito para trabar o engañar al análisis. El tope de tiempo es holgado
// para que no falle en equipos lentos: lo que busca es un recorrido que crece sin control.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarCorreo } from '../../ext/src/correo/analizar.js';
import { leerAutenticacion } from '../../ext/src/correo/autenticacion.js';
import { leerDireccion } from '../../ext/src/correo/eml.js';
import { leerHtml, sinEntidades } from '../../ext/src/correo/html.js';
import { detectarEnganos } from '../../ext/src/detectores/enganos.js';
import { detectarPagina } from '../../ext/src/detectores/pagina.js';
import { desarmar } from '../../ext/src/informe.js';
import { datos } from './datos.js';

const TOPE_MS = 3000;

async function aTiempo(que, accion) {
  const inicio = performance.now();
  const resultado = await accion();
  const tardo = Math.round(performance.now() - inicio);
  assert.ok(tardo < TOPE_MS, `${que}: ${tardo} ms`);
  return resultado;
}

const correo = (cabeceras, cuerpo = '') => new TextEncoder().encode(
  `From: a@example.com\r\nSubject: x\r\n${cabeceras}\r\n\r\n${cuerpo}`,
);

test('el lector de HTML aguanta marcas sin cerrar', async () => {
  const casos = {
    menores: '<'.repeat(1_500_000),
    atributos: `<a ${'x '.repeat(500_000)}`,
    comillas: `<a href="${'a'.repeat(1_500_000)}`,
    comentarios: '<!--'.repeat(300_000),
    scripts: '<script></scripx>'.repeat(80_000),
    enlaces: '<a href=http://x.com>'.repeat(60_000),
    entidades: `<p>${'&'.repeat(500_000)}${'&#x41'.repeat(100_000)}`,
  };
  for (const [que, html] of Object.entries(casos)) await aTiempo(que, () => leerHtml(html));
  await aTiempo('entidades sueltas', () => sinEntidades('&#99999999;&aaaaaaaaaa;'.repeat(50_000)));
});

test('las cabeceras armadas a propósito no traban el análisis', async () => {
  const casos = {
    continuadas: ` ${'a\r\n '.repeat(100_000)}`,
    codificadas: `X: ${'=?utf-8?q?'.repeat(800)}\r\nTo: ${`=?utf-8?q?a?=${' '.repeat(60)}`.repeat(100)}`,
    parametros: `Content-Disposition: attachment; filename*${'1'.repeat(1900)}x="y"`,
    comillas: `Content-Type: multipart/mixed; boundary="${'\\'.repeat(5000)}`,
    direccion: `Reply-To: ${'<'.repeat(4000)}${'a'.repeat(4000)}`,
    autenticacion: `Authentication-Results: ${'('.repeat(2000)}${' spf='.repeat(400)}`,
  };
  for (const [que, cabeceras] of Object.entries(casos)) await aTiempo(que, () => analizarCorreo(correo(cabeceras), datos));
  await aTiempo('dirección', () => leerDireccion('a@'.repeat(4000)));
  await aTiempo('autenticación', () => leerAutenticacion('spf'.repeat(2000)));
});

test('un cuerpo grande o anidado se analiza con topes', async () => {
  const puntuacion = `http://${'!'.repeat(1990)}a `.repeat(100);
  await aTiempo('puntuación', () => analizarCorreo(correo('Content-Type: text/plain', puntuacion), datos));
  const muchos = Array.from({ length: 2000 }, (_, i) => `http://paypa1-${i}.verificar-cuenta.xyz/${'seguro/'.repeat(250)}`).join(' ');
  const r = await aTiempo('muchos enlaces', () => analizarCorreo(correo('Content-Type: text/plain', muchos), datos));
  assert.ok(r.correo.cantidadDeEnlaces <= 200);
  const anidado = Array.from({ length: 60 }, (_, i) => `--b${i}\r\nContent-Type: multipart/mixed; boundary=b${i + 1}\r\n`).join('\r\n');
  await aTiempo('anidado', () => analizarCorreo(correo('Content-Type: multipart/mixed; boundary=b0', `${anidado}${'x'.repeat(2_000_000)}`), datos));
  const partes = '--z\r\nContent-Disposition: attachment; filename=a.exe\r\n\r\nx\r\n'.repeat(5000);
  const conPartes = await aTiempo('muchas partes', () => analizarCorreo(correo('Content-Type: multipart/mixed; boundary=z', partes), datos));
  assert.ok(conPartes.correo.adjuntos.length <= 50);
  const grande = new Uint8Array(10 * 1024 * 1024 + 1);
  assert.deepEqual(await analizarCorreo(grande, datos), { analizable: false });
});

test('las frases y el código buscados no se disparan en tiempo', async () => {
  const base = { titulo: '', encabezados: [], enlaces: [], scripts: [] };
  const textos = {
    llamadas: `${'llama '.repeat(13)}1${'('.repeat(7800)}`,
    ventana: `${'win '.repeat(5000)}${'+'.repeat(5000)}`,
    actualiza: 'your browser '.repeat(2000),
    permitir: 'click on the button '.repeat(1500),
  };
  for (const [que, texto] of Object.entries(textos)) await aTiempo(que, () => detectarEnganos({ ...base, texto }));
  const scripts = ['curl '.repeat(4000), '\\x41'.repeat(4999) + 'z', `atob("${'A'.repeat(799)}") `.repeat(24), 'eval ( window.'.repeat(1400)];
  await aTiempo('scripts', () => detectarEnganos({ ...base, texto: '', scripts }));
  const bloqueos = ['addEventListener("contextmenu"'.repeat(600), 'location='.repeat(2000), `window.open("${'a'.repeat(19000)}`];
  const vacia = { ...base, url: 'https://ejemplo.com/', texto: '', formularios: [], camposSueltos: [], imagenes: [], iconos: [], marcos: [], recursos: [], manejadores: [], refrescos: [] };
  await aTiempo('código', () => detectarPagina({ ...vacia, scripts: [...scripts, ...bloqueos] }, datos));
  await aTiempo('desarmar', () => desarmar('a.@'.repeat(300_000)));
});

test('una letra que cambia de largo en minúsculas no esconde enlaces ni formularios', () => {
  const r = leerHtml(`${'İ'.repeat(20)}<a href="http://real.com">z</a><script>${'İ'.repeat(5)}</SCRIPT><form action="/x"><input type=password></form>`);
  assert.deepEqual(r.enlaces, [{ href: 'http://real.com', texto: 'z' }]);
  assert.equal(r.formularios[0].campos[0].tipo, 'password');
});

test('tabulaciones y saltos dentro de una dirección no la esconden', async () => {
  const r = await analizarCorreo(correo('Content-Type: text/html', '<a href="h&#9;ttp://paypa1-x.com/&#10;a">z</a>'), datos);
  assert.deepEqual(r.correo.enlaces, ['http://paypa1-x.com/a']);
});

test('un texto plano largo no deja fuera el contenido en HTML', async () => {
  const cuerpo = ['--z', 'Content-Type: text/plain', '', 'relleno '.repeat(8000), '--z', 'Content-Type: text/html', '',
    '<p>Tu cuenta será suspendida</p>', '--z--'].join('\r\n');
  const r = await analizarCorreo(correo('Content-Type: multipart/alternative; boundary=z', cuerpo), datos);
  assert.ok(r.senales.some((s) => s.id === 'urgencia-presion'));
});
