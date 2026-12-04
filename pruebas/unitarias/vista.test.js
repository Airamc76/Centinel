import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { aLaVista } from '../../ext/src/vista.js';

test('el panel muestra los caracteres invisibles en lugar de obedecerlos', () => {
  assert.equal(aLaVista('factura‮gpj.exe'), 'factura[U+202E]gpj.exe');
  assert.equal(aLaVista('Pay​Pal'), 'Pay[U+200B]Pal');
  assert.equal(aLaVista('a'.repeat(5000)).length, 400);
});

test('el panel nunca inserta HTML', () => {
  for (const archivo of ['vista.js', 'panel.js', 'fondo.js', 'automatico.js', 'lista-amenazas.js', 'investigar.js']) {
    const codigo = readFileSync(new URL(`../../ext/src/${archivo}`, import.meta.url), 'utf8');
    assert.doesNotMatch(codigo, /innerHTML|outerHTML|insertAdjacentHTML|document.write/, archivo);
  }
});

test('el único pedido a internet es la descarga de la lista, sin datos de la persona', () => {
  const codigo = readFileSync(new URL('../../ext/src/lista-amenazas.js', import.meta.url), 'utf8');
  const pedidos = [...codigo.matchAll(/\bfetch\(([^,)]+)/g)].map((m) => m[1]);
  assert.deepEqual(pedidos, ['URL_LISTA']);
  assert.match(codigo, /credentials: 'omit', referrerPolicy: 'no-referrer'/);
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
