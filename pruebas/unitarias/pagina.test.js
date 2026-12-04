import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectarPagina } from '../../ext/src/detectores/pagina.js';
import { validarPagina } from '../../ext/src/validar-pagina.js';
import { datos } from './datos.js';

const pagina = (extra = {}) => validarPagina({ url: 'https://sitio-ejemplo.com/', ...extra });
const ids = (extra) => detectarPagina(pagina(extra), datos).senales.map((s) => s.id);
const conClave = (accion = '') => ({ formularios: [{ accion, campos: [{ tipo: 'password' }] }] });
const campo = (c) => ({ camposSueltos: [c] });

const casos = {
  'formulario-credenciales-externo': {
    si: [conClave('https://otro-sitio.com/x'), conClave('mailto:a@b.com'), conClave('http://sitio-ejemplo.com/x'),
      { formularios: [{ accion: '', accionesDeBotones: ['https://otro-sitio.com/x'], campos: [{ tipo: 'password' }] }] },
      conClave('https://docs.google.com/forms/d/e/x/formResponse')],
    no: [conClave(), conClave('https://login.sitio-ejemplo.com/x'), conClave('https://accounts.google.com/x'),
      conClave('javascript:void(0)'),
      { url: 'https://login.live.com/', ...conClave('https://login.microsoftonline.com/x') },
      { formularios: [{ accion: 'https://otro-sitio.com/x', campos: [{ tipo: 'email' }] }] }],
  },
  'formulario-credenciales-http': {
    si: [{ url: 'http://sitio-ejemplo.com/', ...conClave() }, { url: 'http://203.0.113.5/', ...conClave() }],
    no: [conClave(), { url: 'http://localhost:8080/', ...conClave() }, { url: 'http://10.0.0.1/', ...conClave() }],
  },
  'marca-suplantada': {
    si: [{ titulo: 'PayPal - Iniciar sesión', ...conClave() }, { encabezados: ['Mercado Pago'], ...conClave() },
      { imagenes: [{ alt: 'Netflix', ancho: 160 }], ...conClave() },
      { imagenes: [{ src: 'https://www.paypalobjects.com/img/logo.png', ancho: 120 }], ...conClave() }],
    no: [{ titulo: 'PayPal sube sus comisiones' }, { titulo: 'Inicia sesión con Google', ...conClave() },
      { url: 'https://www.paypal.com/', titulo: 'PayPal', ...conClave() },
      { imagenes: [{ alt: 'Google', ancho: 20 }], ...conClave() },
      { titulo: 'Tarta de apple', ...conClave() }, { titulo: 'Panalpina', ...conClave() }],
  },
  'favicon-ajeno': {
    si: [{ iconos: ['https://www.paypalobjects.com/favicon.ico'] }],
    no: [{ iconos: ['https://sitio-ejemplo.com/favicon.ico'] },
      { iconos: ['https://www.google.com/s2/favicons?domain=x'] },
      { url: 'https://www.paypal.com/', iconos: ['https://www.paypalobjects.com/favicon.ico'] }],
  },
  'pide-datos-sensibles': {
    si: [campo({ nombre: 'cardNumber' }), campo({ nombre: 'user_cvv' }), campo({ pista: 'Clave token' }),
      campo({ autocompletar: 'one-time-code' }), campo({ pista: 'Frase de recuperación' }), campo({ nombre: 'pin' })],
    no: [campo({ nombre: 'shipping' }), campo({ nombre: 'opinion' }), campo({ pista: 'Código postal' }),
      campo({ nombre: 'search' }), campo({ nombre: 'email', pista: 'Correo' })],
  },
  'urgencia-presion': {
    si: [{ texto: 'Tu cuenta será SUSPENDIDA hoy' }, { titulo: 'Your account has been locked' }],
    no: [{ texto: 'Atención las 24 horas' }, { texto: 'Últimas unidades en oferta' }],
  },
  'codigo-ofuscado': {
    si: [{ scripts: ['eval(atob("x"))'] }, { scripts: ['document.write(unescape("%3c"))'] },
      { scripts: [`var a = atob("${'A'.repeat(900)}")`] }],
    no: [{ scripts: ['const x = atob(token)'] }, { scripts: ['console.log("hola")'] }],
  },
  'clic-derecho-bloqueado': {
    si: [{ manejadores: [{ evento: 'contextmenu', codigo: 'return false' }] },
      { scripts: ['document.addEventListener("contextmenu", e => e.preventDefault())'] },
      { scripts: ['if (e.keyCode == 123) { return false }'] }],
    no: [{ scripts: ['el.addEventListener("click", e => e.preventDefault())'] }],
  },
  'iframe-invisible': {
    si: [{ marcos: [{ src: 'https://otro-sitio.com/', oculto: true }] }],
    no: [{ marcos: [{ src: 'https://otro-sitio.com/', oculto: false }] },
      { marcos: [{ src: 'https://www.googletagmanager.com/ns', oculto: true }] },
      { marcos: [{ src: 'https://cdn.sitio-ejemplo.com/', oculto: true }] },
      { marcos: [{ src: 'about:blank', oculto: true }] }],
  },
  'descarga-automatica': {
    si: [{ refrescos: ['0; url=https://x.com/a.exe'] }, { scripts: ['window.location.href = "/factura.hta"'] },
      { enlaces: [{ href: 'https://x.com/imagen.iso?id=1' }] }, { enlaces: [{ href: 'https://x.com/a.js', descarga: true }] }],
    no: [{ enlaces: [{ href: 'https://x.com/app.js' }] }, { enlaces: [{ href: 'https://x.com/guia.pdf', descarga: true }] },
      { refrescos: ['300'] }, { scripts: ['location.href = "/inicio"'] }],
  },
  'texto-vs-destino': {
    si: [{ enlaces: [{ texto: 'www.paypal.com', href: 'https://otro-sitio.com/' }] }],
    no: [{ enlaces: [{ texto: 'Leer más', href: 'https://otro-sitio.com/' }] }],
  },
};

for (const [id, { si, no }] of Object.entries(casos)) {
  test(`detector de página: ${id}`, () => {
    for (const c of si) assert.ok(ids(c).includes(id), `debía detectar ${JSON.stringify(c).slice(0, 150)}`);
    for (const c of no) assert.ok(!ids(c).includes(id), `no debía detectar ${JSON.stringify(c).slice(0, 150)}`);
  });
}

test('resiste trampas en el texto y en el campo de contraseña', () => {
  assert.ok(ids({ titulo: 'Pay\u200bPal', ...conClave() }).includes('marca-suplantada'));
  assert.ok(ids({ titulo: '\u0420ay\u0420al', ...conClave() }).includes('marca-suplantada'));
  assert.ok(ids({ texto: 'tu cuen\u00adta será suspendida' }).includes('urgencia-presion'));
  const disfrazado = { formularios: [{ accion: 'https://otro-sitio.com/', campos: [{ tipo: 'text', autocompletar: 'current-password' }] }] };
  assert.ok(ids(disfrazado).includes('formulario-credenciales-externo'));
});

test('varios enlaces engañosos cuentan como una sola señal', () => {
  const enlaces = Array.from({ length: 5 }, () => ({ texto: 'paypal.com', href: 'https://otro-sitio.com/' }));
  const [s, ...resto] = detectarPagina(pagina({ enlaces }), datos).senales;
  assert.equal(resto.length, 0);
  assert.equal(s.evidencia.cantidad, 5);
});

test('lo que llega de la página se valida: basura sin errores', () => {
  assert.equal(validarPagina(null), null);
  assert.equal(validarPagina({ url: 7 }), null);
  const basura = {
    url: 'https://x.com/', titulo: { toString: () => 'x' }, formularios: [null, 3, { campos: 'no' }],
    camposSueltos: {}, enlaces: [undefined], scripts: [5, null], marcos: 'x', manejadores: [[]], refrescos: [{}],
  };
  assert.doesNotThrow(() => detectarPagina(validarPagina(basura), datos));
});

test('lo que llega de la página se recorta', () => {
  const p = validarPagina({ url: 'https://x.com/', texto: 'a'.repeat(1e6), enlaces: Array(5000).fill({}) });
  assert.equal(p.texto.length, 30000);
  assert.equal(p.enlaces.length, 600);
});
