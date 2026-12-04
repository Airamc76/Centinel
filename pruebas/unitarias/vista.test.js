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
  for (const archivo of ['vista.js', 'panel.js', 'fondo.js']) {
    const codigo = readFileSync(new URL(`../../ext/src/${archivo}`, import.meta.url), 'utf8');
    assert.doesNotMatch(codigo, /innerHTML|outerHTML|insertAdjacentHTML|document.write/, archivo);
  }
});

test('el manifest pide solo los permisos mínimos', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../ext/manifest.json', import.meta.url), 'utf8'));
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'contextMenus', 'scripting', 'sidePanel', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
  assert.equal(manifest.key, undefined);
});
