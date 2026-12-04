import { test } from 'node:test';
import assert from 'node:assert/strict';
import { motivoDelFallo, seFue } from '../../ext/src/fallos.js';

const e = (mensaje) => new Error(mensaje);

test('una pestaña cerrada o una página reemplazada no cuentan como fallo', () => {
  for (const mensaje of ['No tab with id: 249861700', 'The tab was closed.', 'Frame with ID 0 was removed.', 'Frame with ID 12 was removed.']) {
    assert.equal(seFue(e(mensaje)), true, mensaje);
  }
  assert.equal(seFue(e('Cannot access contents of the page.')), false);
});

test('los fallos al leer una pestaña se clasifican', () => {
  assert.equal(motivoDelFallo(e('Cannot access contents of url'), undefined), 'sin-permiso');
  assert.equal(motivoDelFallo(e('Cannot access a chrome:// URL'), 'chrome://version'), 'no-analizable');
  assert.equal(motivoDelFallo(e('The extensions gallery cannot be scripted.'), 'https://x.com'), 'no-analizable');
  assert.equal(motivoDelFallo(e('algo inesperado'), 'https://x.com'), 'error');
});
