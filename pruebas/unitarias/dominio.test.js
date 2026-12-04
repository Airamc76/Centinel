import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodificarPunycode, descomponerURL, distanciaEdicion, esIPPrivada, esqueleto, mezclaAlfabetos,
  separarDominio,
} from '../../ext/src/dominio.js';
import { datos } from './datos.js';

const lista = datos.listaSufijos;

test('dominio registrado según la Public Suffix List', () => {
  const casos = {
    'www.mercadolibre.com.ar': 'mercadolibre.com.ar',
    'paypal.com.verificar-cuenta.xyz': 'verificar-cuenta.xyz',
    'alguien.github.io': 'alguien.github.io',
    'a.b.example.co.uk': 'example.co.uk',
    // comodín *.ck y su excepción !www.ck
    'x.algo.ck': 'x.algo.ck',
    'www.ck': 'www.ck',
  };
  for (const [host, esperado] of Object.entries(casos)) {
    assert.equal(separarDominio(host, lista).dominioRegistrado, esperado, host);
  }
});

test('un sufijo público suelto no tiene dominio registrado', () => {
  assert.equal(separarDominio('com.ar', lista).dominioRegistrado, null);
  assert.equal(separarDominio('localhost', lista).dominioRegistrado, null);
});

test('decodifica punycode', () => {
  assert.equal(decodificarPunycode('espaa-rta'), 'españa');
  assert.equal(decodificarPunycode('pple-43d'), 'аpple');
  assert.equal(decodificarPunycode('???'), null);
});

test('punycode coincide con la codificación del navegador', () => {
  for (const nombre of ['münchen', 'peña', 'раураl', 'ñandú-total']) {
    const ascii = new URL(`http://${nombre}.com`).hostname.split('.')[0];
    assert.equal(decodificarPunycode(ascii.slice(4)), nombre);
  }
});

test('detecta mezcla de alfabetos', () => {
  assert.equal(mezclaAlfabetos('аpple'), true);
  assert.equal(mezclaAlfabetos('españa'), false);
  assert.equal(mezclaAlfabetos('почта'), false);
});

test('esqueleto unifica caracteres que se confunden', () => {
  assert.equal(esqueleto('g00gle'), esqueleto('google'));
  assert.equal(esqueleto('rnicrosoft'), esqueleto('microsoft'));
  assert.equal(esqueleto('paypa1'), esqueleto('paypal'));
});

test('distancia de edición con transposición', () => {
  assert.equal(distanciaEdicion('netflix', 'netflix'), 0);
  assert.equal(distanciaEdicion('netflix', 'netlfix'), 1);
  assert.equal(distanciaEdicion('netflix', 'netflx'), 1);
  assert.equal(distanciaEdicion('abc', ''), 3);
});

test('descompone URL y descarta otros protocolos', () => {
  const u = descomponerURL('https://Login.PayPal.com./ruta?x=1', lista);
  assert.equal(u.host, 'login.paypal.com');
  assert.equal(u.subdominio, 'login');
  assert.equal(u.ruta, '/ruta?x=1');
  assert.equal(descomponerURL('javascript:alert(1)', lista), null);
  assert.equal(descomponerURL('no es una url', lista), null);
});

test('reconoce IP, incluso escrita como número, y las privadas', () => {
  assert.equal(descomponerURL('http://3232235777/', lista).host, '192.168.1.1');
  assert.equal(esIPPrivada('192.168.1.1'), true);
  assert.equal(esIPPrivada('203.0.113.7'), false);
  assert.equal(esIPPrivada('[::1]'), true);
});
