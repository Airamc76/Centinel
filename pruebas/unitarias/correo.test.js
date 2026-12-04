import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analizarCorreo, analizarCorreoAbierto } from '../../ext/src/correo/analizar.js';
import { leerAutenticacion } from '../../ext/src/correo/autenticacion.js';
import { leerCorreo } from '../../ext/src/correo/eml.js';
import { leerHtml } from '../../ext/src/correo/html.js';
import { datos } from './datos.js';

const bytes = (texto) => new TextEncoder().encode(texto);
const mensaje = (cabeceras, cuerpo = '') => bytes(`${cabeceras.join('\r\n')}\r\n\r\n${cuerpo}`);
const ejemplo = (nombre) => readFileSync(new URL(`../fixtures/correos/${nombre}.eml`, import.meta.url));
const ids = (r) => r.senales.map((s) => s.id).sort();
const BASE = ['Subject: Prueba', 'Date: Fri, 04 Dec 2026 10:00:00 +0000'];
const simple = (de, extra = [], cuerpo = 'Hola.') => analizarCorreo(mensaje([`From: ${de}`, ...BASE, ...extra], cuerpo), datos);

test('el correo de práctica sospechoso explica cada problema', async () => {
  const r = await analizarCorreo(ejemplo('practica-sospechoso'), datos);
  assert.deepEqual(ids(r), ['correo-adjunto-disfrazado', 'correo-dmarc-falla', 'correo-nombre-con-otra-direccion',
    'correo-responder-a-otro-dominio', 'texto-vs-destino', 'urgencia-presion'].sort());
  assert.equal(r.nivel.id, 'critico');
  assert.equal(r.correo.asunto, 'Tu cuenta será suspendida (ejemplo de práctica)');
  assert.equal(r.correo.adjuntos[0].nombre, 'factura.pdf.exe');
  assert.match(r.correo.adjuntos[0].sha256, /^[0-9a-f]{64}$/);
  assert.equal(r.correo.autenticacion.dmarc, 'fail');
  assert.deepEqual(r.correo.enlaces, ['http://example.net/ingreso']);
});

test('el correo de práctica normal no tiene señales', async () => {
  const r = await analizarCorreo(ejemplo('practica-normal'), datos);
  assert.deepEqual(ids(r), []);
  assert.deepEqual(r.avisos, []);
  assert.equal(r.dominio, 'example.com');
});

test('un archivo que no es un correo se rechaza', async () => {
  for (const contenido of ['', 'hola\nmundo', '{"a":1}', '<html><body>Una página</body></html>']) {
    assert.deepEqual(await analizarCorreo(bytes(contenido), datos), { analizable: false }, contenido);
  }
});

test('decodifica partes anidadas, juegos de caracteres y nombres largos', () => {
  const correo = leerCorreo(mensaje([
    'From: =?iso-8859-1?Q?Jos=E9_P=E9rez?= <jose@example.com>', ...BASE,
    'Content-Type: multipart/mixed; boundary=a',
  ], [
    '--a', 'Content-Type: multipart/alternative; boundary="b"', '',
    '--b', 'Content-Type: text/plain; charset=iso-8859-1', 'Content-Transfer-Encoding: quoted-printable', '', 'Caf=E9 y =', 'pan',
    '--b', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', Buffer.from('<b>Señal</b>').toString('base64'),
    '--b--',
    '--a', 'Content-Type: application/pdf', "Content-Disposition: attachment; filename*0*=utf-8''informe%20de%20; filename*1*=a%C3%B1o.pdf", '', 'x',
    '--a--',
  ].join('\r\n')));
  assert.equal(correo.de.nombre, 'José Pérez');
  assert.equal(correo.texto, 'Café y pan');
  assert.equal(correo.html, '<b>Señal</b>');
  assert.deepEqual(correo.adjuntos.map((a) => a.nombre), ['informe de año.pdf']);
});

test('solo vale el primer resultado de autenticación y los comentarios no cuentan', () => {
  const correo = leerCorreo(mensaje([
    'Authentication-Results: mx.receptor.com; dmarc=fail (nota: dmarc=pass) header.from=x.com',
    'Authentication-Results: falso.com; dmarc=pass', 'From: a@x.com', ...BASE,
  ]));
  assert.equal(leerAutenticacion(correo.resultadosDeAutenticacion).dmarc, 'fail');
  assert.equal(leerAutenticacion(''), null);
  assert.equal(leerAutenticacion('mx; dkim=fail; dkim=pass').dkim, 'pass');
});

test('sin resultados de autenticación se avisa, sin sumar puntos', async () => {
  const r = await simple('a@example.com');
  assert.equal(r.puntaje, 0);
  assert.equal(r.avisos[0].id, 'sin-autenticacion');
});

test('una falla de SPF no cuenta si DMARC se superó', async () => {
  assert.deepEqual(ids(await simple('a@example.com', ['Authentication-Results: mx; spf=softfail; dmarc=pass'])), []);
  assert.deepEqual(ids(await simple('a@example.com', ['Authentication-Results: mx; spf=softfail; dkim=pass'])), ['correo-spf-dkim-falla']);
});

test('decir que es una marca desde otro dominio es una señal; escribir desde la marca, no', async () => {
  const falso = await simple('PayPal <avisos@correo-seguro.xyz>');
  assert.ok(ids(falso).includes('correo-remitente-suplanta-marca'));
  assert.deepEqual(ids(await simple('PayPal <service@paypal.com>')), []);
  // Una persona cuyo nombre coincide con una palabra común no suplanta a nadie.
  assert.deepEqual(ids(await simple('Julia Apple Torres <julia@example.com>')), []);
  assert.ok(ids(await simple('Soporte Apple <ayuda@example.com>')).includes('correo-remitente-suplanta-marca'));
});

test('una contraseña pedida dentro del correo con una marca imitada es riesgo alto', async () => {
  const r = await simple('PayPal <avisos@example.com>', ['Content-Type: text/html'],
    '<form action="https://example.net/x"><input type=password name=clave></form>');
  assert.ok(ids(r).includes('correo-formulario'));
  assert.ok(r.puntaje >= 55);
});

const conAdjunto = (nombre) => analizarCorreo(mensaje(['From: a@example.com', ...BASE, 'Content-Type: multipart/mixed; boundary=z'],
  `--z\r\nContent-Disposition: attachment; filename="${nombre}"\r\n\r\nx\r\n--z--`), datos);

test('los adjuntos se juzgan por su nombre', async () => {
  const casos = {
    'programa.exe': 'correo-adjunto-ejecutable', 'foto.jpg.scr': 'correo-adjunto-disfrazado',
    'factura\u202Efdp.exe': 'correo-adjunto-disfrazado', 'planilla.xlsm': 'correo-adjunto-con-macros',
    'documento.html': 'correo-adjunto-html', 'fotos.zip': 'correo-adjunto-comprimido', 'programa.exe. ': 'correo-adjunto-ejecutable',
  };
  for (const [nombre, id] of Object.entries(casos)) assert.deepEqual(ids(await conAdjunto(nombre)), [id], nombre);
  assert.deepEqual(ids(await conAdjunto('informe.v2.pdf')), []);
});

test('los enlaces repetidos de un mismo tipo forman una sola señal', async () => {
  const r = await simple('a@example.com', ['Content-Type: text/html'],
    '<a href="http://paypa1-uno.com/">a</a> <a href="http://paypa1-dos.com/">b</a> <a href="javascript:alert(1)">c</a> <a href="mailto:x@y.com">d</a>');
  const typo = r.senales.filter((s) => s.id === 'typosquatting');
  assert.equal(typo.length, 1);
  assert.equal(typo[0].evidencia.cantidad, 2);
  assert.equal(r.correo.cantidadDeEnlaces, 2);
});

const abierto = (extra = {}) => analizarCorreoAbierto({
  asunto: 'Tu cuenta será suspendida', de: { nombre: 'PayPal', direccion: 'Avisos@Correo-Seguro.xyz' }, fecha: 'hoy',
  texto: 'Entra en www.paypal.com', enlaces: [{ texto: 'www.paypal.com', href: 'https://paypa1-seguro.xyz/x' }], adjuntos: ['factura.pdf.exe'], ...extra,
}, datos);

test('un correo abierto en la bandeja se analiza sin archivo', () => {
  const r = abierto();
  for (const id of ['correo-remitente-suplanta-marca', 'correo-adjunto-disfrazado', 'texto-vs-destino', 'urgencia-presion']) assert.ok(ids(r).includes(id), id);
  assert.equal(r.correo.origen, 'bandeja');
  assert.equal(r.correo.de.direccion, 'avisos@correo-seguro.xyz');
  assert.deepEqual(r.correo.adjuntos, [{ nombre: 'factura.pdf.exe', tipo: '', tamano: null, sha256: null }]);
  assert.match(r.avisos[0].texto, /Mostrar original/);
});

test('lo que llega desde la bandeja se valida antes de usarlo', () => {
  assert.deepEqual(analizarCorreoAbierto(null, datos), { analizable: false });
  assert.deepEqual(analizarCorreoAbierto({ asunto: 'x' }, datos), { analizable: false });
  const r = abierto({ asunto: { raro: 1 }, enlaces: 'no es una lista', adjuntos: [7, null], pideContrasena: 'sí' });
  assert.equal(r.correo.asunto, '');
  assert.deepEqual(r.correo.adjuntos, []);
  assert.ok(!ids(r).includes('correo-formulario'));
});

test('el HTML se lee sin ejecutar nada ni tomar el contenido de scripts o comentarios', () => {
  const r = leerHtml('<!-- <a href="http://oculto.com">x</a> --><script>var a = "<a href=http://script.com>";</script><style>a{}</style>'
    + '<A HREF=\'http://real.com/?a=1&amp;b=2\' title="x>y">Ver <b>m&aacute;s</b></A> 3 < 4');
  assert.deepEqual(r.enlaces, [{ href: 'http://real.com/?a=1&b=2', texto: 'Ver más' }]);
  assert.equal(r.texto, 'Ver más 3 < 4');
});

test('atributos con nombres especiales no alteran el resultado', () => {
  const r = leerHtml('<a __proto__="x" constructor="y" href="http://real.com">z</a><input __proto__="a">');
  assert.deepEqual(r.enlaces, [{ href: 'http://real.com', texto: 'z' }]);
  assert.equal({}.href, undefined);
});

test('los datos del remitente repetidos en el encabezado no cambian el resultado', () => {
  const casos = [
    'mx.receptor.com; spf=pass smtp.mailfrom="; dmarc=pass x"@malo.com; dmarc=fail header.from=x.com',
    'mx.receptor.com; spf=pass smtp.mailfrom=" dmarc=pass "@malo.com; dmarc=fail',
    'mx.receptor.com; spf=pass (remitente " ) smtp.mailfrom=a@malo.com; dmarc=fail',
    'mx.receptor.com; dkim=pass header.i=x dmarc=pass; dmarc=fail',
  ];
  for (const cabecera of casos) assert.equal(leerAutenticacion(cabecera).dmarc, 'fail', cabecera);
});

test('un encabezado sin nombre de servidor se entiende igual', () => {
  const a = leerAutenticacion('spf=fail (sender IP is 192.0.2.1) smtp.mailfrom=x.com; dkim=none; dmarc=fail action=none');
  assert.deepEqual(a, { servidor: 'sin identificar', spf: 'fail', dkim: 'none', dmarc: 'fail' });
});
