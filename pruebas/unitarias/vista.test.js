import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aLaVista } from '../../ext/src/vista.js';

test('el panel muestra los caracteres invisibles en lugar de obedecerlos', () => {
  assert.equal(aLaVista('factura\u202Egpj.exe'), 'factura[U+202E]gpj.exe');
  assert.equal(aLaVista('Pay\u200BPal'), 'Pay[U+200B]Pal');
  assert.equal(aLaVista('a'.repeat(5000)).length, 400);
});

test('el panel nunca inserta HTML', () => {
  for (const archivo of ['vista.js', 'panel.js', 'fondo.js', 'automatico.js', 'lista-amenazas.js', 'investigar.js', 'consultas.js',
    'informe.js', 'confianza.js', 'extraer-correo.js', 'correo/analizar.js', 'correo/eml.js', 'correo/html.js', 'correo/validar.js', 'red.js', 'recomendaciones.js']) {
    const codigo = readFileSync(new URL(`../../ext/src/${archivo}`, import.meta.url), 'utf8');
    assert.doesNotMatch(codigo, /innerHTML|outerHTML|insertAdjacentHTML|document.write/, archivo);
  }
});

test('los pedidos a internet van solo a los destinos declarados, sin cookies ni referencia', () => {
  const esperados = { 'lista-amenazas.js': ['fuente.url'], 'consultas.js': ['`${DNS_SEGURO}?name=${encodeURIComponent(host)}&type=A`', '`${RDAP}${encodeURIComponent(dominio)}`'] };
  for (const [archivo, destinos] of Object.entries(esperados)) {
    const codigo = readFileSync(new URL(`../../ext/src/${archivo}`, import.meta.url), 'utf8');
    assert.deepEqual([...codigo.matchAll(/\bfetch\((`[^`]*`|[A-Za-z_.]+)/g)].map((m) => m[1]), destinos, archivo);
    assert.match(codigo, /credentials: 'omit', referrerPolicy: 'no-referrer'/, archivo);
  }
});

test('el manifest pide solo los permisos mínimos', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../ext/manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'contextMenus', 'scripting', 'sidePanel', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  // El acceso a las páginas es opcional: lo concede la persona al activar el análisis automático.
  assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*']);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.key, undefined);
});
