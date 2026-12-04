import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarEnlace, analizarPagina } from '../../ext/src/analizar.js';
import { nivelDe, puntuar } from '../../ext/src/puntaje.js';
import { PESOS } from '../../ext/src/pesos.js';
import { datos } from './datos.js';

const s = (id, categoria = 'pagina', confianza = 'media') => ({ id, categoria, confianza, peso: PESOS[id] });
const sumaDeAportes = (r) => r.senales.reduce((t, x) => t + x.aporte, r.ajuste?.puntos ?? 0);

test('límites de cada nivel', () => {
  const casos = [[0, 'sin-senales'], [9, 'sin-senales'], [10, 'bajo'], [29, 'bajo'], [30, 'medio'], [54, 'medio'],
    [55, 'alto'], [79, 'alto'], [80, 'critico'], [100, 'critico']];
  for (const [puntaje, id] of casos) assert.equal(nivelDe(puntaje).id, id, String(puntaje));
});

test('sin señales: cero puntos y evidencia débil', () => {
  const r = puntuar([]);
  assert.equal(r.puntaje, 0);
  assert.equal(r.solidez, 'debil');
});

test('muchas señales débiles no igualan una fuerte', () => {
  const debiles = ['favicon-ajeno', 'urgencia-presion', 'codigo-ofuscado', 'clic-derecho-bloqueado', 'iframe-invisible'];
  const r = puntuar(debiles.map((id) => s(id)));
  assert.equal(r.puntaje, 20);
  assert.ok(r.puntaje < PESOS['formulario-credenciales-externo']);
});

test('hay tope por categoría y el total no pasa de 100', () => {
  const fuertes = ['formulario-credenciales-externo', 'marca-suplantada', 'descarga-automatica', 'formulario-credenciales-http'];
  assert.equal(puntuar(fuertes.map((id) => s(id))).puntaje, 70);
  const todo = [...fuertes.map((id) => s(id)), s('typosquatting', 'dominio'), s('texto-vs-destino', 'url')];
  assert.equal(puntuar(todo).puntaje, 100);
});

test('marca suplantada con contraseña llega como mínimo a Alto', () => {
  const r = puntuar([s('marca-suplantada')], { pideContrasena: true });
  assert.equal(r.nivel.id, 'alto');
  assert.ok(r.ajuste.puntos > 0);
  assert.equal(sumaDeAportes(r), r.puntaje);
});

test('un dominio de confianza rebaja el contenido, no las señales de dominio', () => {
  const r = puntuar([s('pide-datos-sensibles'), s('ip-como-host', 'url')], { confiable: true });
  assert.deepEqual(r.senales.map((x) => [x.id, x.aporte]), [['pide-datos-sensibles', 5], ['ip-como-host', 15]]);
});

test('la evidencia es sólida cuando las señales firmes explican el puntaje', () => {
  const r = puntuar([s('formulario-credenciales-externo', 'pagina', 'alta'), s('marca-suplantada', 'pagina', 'alta'),
    s('pide-datos-sensibles'), s('urgencia-presion', 'pagina', 'baja')]);
  assert.equal(r.solidez, 'solida');
  assert.deepEqual(r.senales.map((x) => x.solidez), ['solida', 'solida', 'moderada', 'debil']);
});

test('una sola señal firme minoritaria no vuelve sólida la evidencia', () => {
  const r = puntuar([s('combosquatting', 'dominio', 'media'), s('arroba-en-url', 'url', 'alta')]);
  assert.equal(r.solidez, 'moderada');
});

test('si el puntaje sale de señales flojas, la evidencia es débil', () => {
  const r = puntuar([s('acortador', 'url', 'baja'), s('tld-riesgo', 'dominio', 'baja')]);
  assert.equal(r.solidez, 'debil');
});

test('en un dominio de confianza, una señal de contenido rebajada es evidencia débil', () => {
  const r = puntuar([s('formulario-credenciales-externo', 'pagina', 'alta')], { confiable: true });
  assert.equal(r.solidez, 'debil');
  assert.equal(r.senales[0].solidez, 'debil');
});

test('la lista de confianza del usuario se aplica', () => {
  const pagina = { url: 'https://mi-intranet-ejemplo.com/', camposSueltos: [{ autocompletar: 'one-time-code' }] };
  assert.equal(analizarPagina(pagina, datos).puntaje, 20);
  assert.equal(analizarPagina(pagina, datos, { dominiosConfianza: ['mi-intranet-ejemplo.com'] }).puntaje, 5);
});

test('páginas no analizables', () => {
  for (const url of ['chrome://extensions', 'file:///c:/a.pdf', 'about:blank']) {
    assert.deepEqual(analizarPagina({ url }, datos), { analizable: false }, url);
  }
  assert.deepEqual(analizarPagina(undefined, datos), { analizable: false });
  assert.deepEqual(analizarPagina({ url: 'https://sitio.com/a.pdf', tipo: 'application/pdf' }, datos), { analizable: false });
});

test('analiza un enlace sin abrirlo', () => {
  const r = analizarEnlace('https://paypa1-login.xyz/', datos, { texto: 'www.paypal.com' });
  assert.equal(r.nivel.id, 'alto');
  assert.equal(sumaDeAportes(r), r.puntaje);
  assert.deepEqual(analizarEnlace('mailto:a@b.com', datos), { analizable: false });
});
