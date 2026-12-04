import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analizarEnlace, analizarPagina } from '../../ext/src/analizar.js';
import { claveDeConfianza } from '../../ext/src/confianza.js';
import { nombresConsultables } from '../../ext/src/consultas.js';
import { descomponerURL } from '../../ext/src/dominio.js';
import { datos } from './datos.js';

const clave = (url) => claveDeConfianza(descomponerURL(url, datos.listaSufijos), datos);
const todas = { fuentes: { phishing: { fecha: '2026-12-04', contiene: () => true } } };

test('qué se guarda al confiar', () => {
  assert.equal(clave('https://www.mi-tienda.com/pagar'), 'mi-tienda.com');
  assert.equal(clave('https://portal.mi-tienda.com/'), 'mi-tienda.com');
  assert.equal(clave('https://ana.github.io/'), 'ana.github.io');
  assert.equal(clave('http://localhost:4200/falsa'), 'localhost');
  assert.equal(clave('http://93.184.216.34/'), '93.184.216.34');
});

test('no se ofrece confiar en marcas conocidas, acortadores ni portadas de plataformas compartidas', () => {
  assert.equal(clave('https://www.paypal.com/'), null);
  assert.equal(clave('https://bit.ly/x'), null);
  const compartida = datos.alojamientos.find((d) => !datos.marcas.some((m) => m.dominios.includes(d)) && !datos.listaSufijos.reglas.has(d));
  assert.equal(clave(`https://${compartida}/`), null, compartida);
  assert.equal(clave(`https://alguien.${compartida}/`), `alguien.${compartida}`);
});

test('confiar corrige las señales de dirección, contenido y lista, y se puede deshacer', () => {
  const crudo = { url: 'https://paypa1-seguro.xyz/', formularios: [{ accion: 'https://otro-destino.com/p', campos: [{ tipo: 'password' }] }] };
  const antes = analizarPagina(crudo, datos, { lista: todas });
  assert.ok(antes.puntaje >= 55);
  assert.equal(antes.confianza.ofrecida, 'paypa1-seguro.xyz');
  const despues = analizarPagina(crudo, datos, { lista: todas, dominiosConfianza: ['paypa1-seguro.xyz'] });
  assert.ok(despues.puntaje < 30, String(despues.puntaje));
  assert.equal(despues.ajuste, null);
  assert.ok(!despues.senales.some((s) => s.id === 'en-lista-de-phishing'));
  assert.deepEqual(despues.confianza, { guardada: 'paypa1-seguro.xyz', ofrecida: null });
});

test('una trampa activa sigue avisando en un sitio de confianza', () => {
  const crudo = { url: 'https://mi-blog.com/', texto: 'No eres un robot: presiona Windows + R y luego Ctrl + V.' };
  const r = analizarPagina(crudo, datos, { dominiosConfianza: ['mi-blog.com'] });
  assert.equal(r.nivel.id, 'alto');
});

test('un sitio de confianza no se consulta en línea y el enlace también respeta la decisión', () => {
  assert.equal(nombresConsultables('https://a.mi-tienda.com/', datos, ['mi-tienda.com']), null);
  assert.equal(nombresConsultables('https://ana.compartido.com/', datos, ['ana.compartido.com']), null);
  const r = analizarEnlace('https://paypa1-seguro.xyz/', datos, { dominiosConfianza: ['paypa1-seguro.xyz'] });
  assert.ok(r.puntaje < 30);
});

test('confiar en un subdominio no cubre a los demás', () => {
  const r = analizarEnlace('https://otro.paypa1-seguro.xyz/', datos, { dominiosConfianza: ['uno.paypa1-seguro.xyz'] });
  assert.equal(r.confianza.guardada, null);
});
