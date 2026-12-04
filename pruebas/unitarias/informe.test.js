import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizarPagina } from '../../ext/src/analizar.js';
import { analizarCorreo } from '../../ext/src/correo/analizar.js';
import { crearInforme, desarmar } from '../../ext/src/informe.js';
import { datos } from './datos.js';

const FECHA = new Date('2026-12-04T19:40:00Z');
const pagina = () => analizarPagina({
  url: 'https://paypa1-seguro.xyz/ingreso', titulo: 'PayPal - Iniciar sesión',
  formularios: [{ accion: 'https://colector-datos.top/p.php', campos: [{ tipo: 'password' }] }],
}, datos);

test('los indicadores quedan desarmados', () => {
  assert.equal(desarmar('https://sitio.xyz/a.php'), 'hxxps://sitio[.]xyz/a[.]php');
  assert.equal(desarmar('ana@sitio.com'), 'ana[@]sitio[.]com');
  assert.equal(desarmar('10.0.0.1'), '10[.]0[.]0[.]1');
});

test('el informe reúne veredicto, señales, ATT&CK, IOC y acciones', () => {
  const { nombre, markdown, json } = crearInforme(pagina(), { fecha: FECHA, version: '0.2.0' });
  assert.equal(nombre, 'centinel-paypa1-seguro.xyz-20261204-1940');
  for (const parte of ['## Resumen', '## Señales', '## MITRE ATT&CK', '## IOC', '### Para el equipo de seguridad', '## Dónde reportar',
    'hxxps://colector-datos[.]top/p[.]php', 'https://attack.mitre.org/techniques/T1566/002/']) {
    assert.ok(markdown.includes(parte), parte);
  }
  const datosJson = JSON.parse(json);
  assert.equal(datosJson.veredicto.puntaje, pagina().puntaje);
  assert.ok(datosJson.ioc.some((i) => i.tipo === 'url' && i.valor.startsWith('hxxps://colector-datos[.]top')));
  assert.ok(datosJson.ioc.every((i) => !/https?:\/\//.test(i.valor)));
  assert.ok(!datosJson.ioc.some((i) => i.valor === 'paypal[.]com'), 'la marca imitada no es un indicador');
  assert.ok(datosJson.acciones.equipo.length >= 3);
});

test('el informe de un correo nombra cada dato en español', async () => {
  const bytes = readFileSync(new URL('../fixtures/correos/practica-sospechoso.eml', import.meta.url));
  const { markdown } = crearInforme(await analizarCorreo(bytes, datos), { tipo: 'correo', fecha: FECHA });
  for (const parte of ['- **Responder a:**', '- **Autenticación:**', 'Nombre visible:', 'SHA-256:', 'suman menos de su peso']) assert.ok(markdown.includes(parte), parte);
  assert.doesNotMatch(markdown, /responderA|nombreVisible|destinoReal|textoVisible/);
});

test('sin señales el informe no inventa nada', () => {
  const { markdown } = crearInforme(analizarPagina({ url: 'https://www.ejemplo.com/' }, datos), { fecha: FECHA });
  assert.ok(markdown.includes('No se detectaron señales.'));
  assert.ok(!/100 ?% seguro|es seguro\./i.test(markdown));
});

test('el contenido hostil no puede crear enlaces, imágenes, HTML ni filas en el informe', async () => {
  const hostil = 'x` | ![px](https://rastreo.example/a.png) <img src=https://rastreo.example/b> [clic](javascript:alert(1)) \\| y';
  const bytes = new TextEncoder().encode([
    `From: "${hostil}" <a@example.com>`, `Subject: ${hostil}`, 'Date: hoy', `Authentication-Results: ${hostil}; dmarc=fail`,
    'Content-Type: multipart/mixed; boundary=z', '', '--z', `Content-Disposition: attachment; filename="${hostil.replace(/"/g, '')}.exe"`, '', 'x',
    '--z', 'Content-Type: text/html', '', `<a href="https://paypa1-x.com/\`|](y)">${hostil}</a>`, '--z--',
  ].join('\r\n'));
  const { markdown } = crearInforme(await analizarCorreo(bytes, datos), { tipo: 'correo', fecha: FECHA });
  // Fuera de los bloques de código solo quedan los enlaces propios del informe.
  const fuera = markdown.replace(/`[^`\n]*`/g, 'C');
  const enlaces = [...fuera.matchAll(/\]\(([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(enlaces.every((u) => /^https:\/\/(attack\.mitre\.org|safebrowsing\.google\.com|www\.microsoft\.com)\//.test(u)), enlaces.join(' '));
  assert.doesNotMatch(fuera, /(?<!\\)<img|!\[/);
  assert.doesNotMatch(markdown, /rastreo\.example/);
  for (const fila of fuera.split('\n').filter((l) => l.startsWith('|'))) {
    const columnas = fila.split(/(?<!\\)\|/).length - 2;
    assert.ok(columnas === 2 || columnas === 4, fila);
  }
});
