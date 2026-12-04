// Las direcciones de estas pruebas son inventadas y nunca se visitan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectarRedirecciones, detectarTextoVsDestino, detectarURL } from '../../ext/src/detectores/url.js';
import { datos } from './datos.js';

const ids = (url) => detectarURL(url, datos).map((s) => s.id);

const detecta = (id, urls) => test(`detecta ${id}`, () => {
  for (const url of urls) assert.ok(ids(url).includes(id), `${url} → ${ids(url)}`);
});

detecta('typosquatting', [
  'https://paypa1.com/', 'https://g00gle.com/', 'https://rnicrosoft.com/', 'https://netlfix.com/',
  'https://mercadolibr.com.ar/', 'https://paypal.xyz/', 'https://paypa1-login.com/',
]);
detecta('homografo-idn', ['https://\u0430pple.com/', 'https://p\u0430ypal.com/']);
detecta('dominio-internacional', ['https://peña.com.ar/']);
detecta('combosquatting', [
  'https://mercadolibre-ayuda.com/', 'https://paypalsecure.com/', 'https://apple-soporte.com/',
]);
detecta('marca-en-subdominio', [
  'https://paypal.com.verificar-cuenta.xyz/', 'https://mercadopago.ejemplo-falso.com/',
  'https://ejemplo-falso.com/paypal.com/entrar',
]);
detecta('alojamiento-gratuito', ['https://alguien.github.io/', 'https://tienda-de-ejemplo.weebly.com/']);
detecta('marca-en-subdominio', [
  'https://profilefacebook-0698.ejemplo-falso.com/', 'https://appleid.apple.com-signin.ejemplo-falso.com/',
  'https://amazon.login-ejemplo.net/', 'https://algo-random.workers.dev/netflix/login',
]);
detecta('combosquatting', ['https://chatwhatsappgrupo.com/', 'https://microsoftayudas.com/']);
detecta('tld-riesgo', ['https://cualquier-cosa.top/']);
detecta('ip-como-host', ['http://203.0.113.7/entrar']);
detecta('arroba-en-url', ['https://paypal.com@ejemplo-falso.com/']);
detecta('acortador', ['https://bit.ly/abc123']);

test('las URL legítimas no generan señales', () => {
  const legitimas = [
    'https://www.paypal.com/signin', 'https://www.mercadolibre.com.ar/', 'https://accounts.google.com/',
    'https://login.microsoftonline.com/', 'https://www.google.com.ar/search?q=paypal.com',
    'https://es.wikipedia.org/wiki/PayPal', 'https://apple.stackexchange.com/', 'https://pineapple.com/',
    'https://www.apply.com/', 'https://stream.com/', 'https://paypay.ne.jp/', 'https://email.com/',
    'https://www.amazon.es/', 'https://gitlab.com/', 'http://192.168.0.1/login', 'http://localhost:3000/',
    'https://www.santander.com.ar/', 'https://green-apple.com/',
    'https://cloud.com/', 'https://mi-cloud.com/', 'https://finance.com/', 'https://mi-finance.com/', 'https://microhost.pl/', 'https://stagram.com/', 'https://letelegramme.fr/',
    'https://github.githubassets.com/', 'https://papal.com/', 'https://pineapple-center.com/',
    'https://pineapplecenter.com/', 'https://duckduckgo.com/?q=paypal.com',
    'https://ejemplo.com/salir?url=google.com', 'https://attorney.example.com/', 'https://amazon.example.org/',
  ];
  for (const url of legitimas) assert.deepEqual(ids(url), [], url);
});

test('detecta una marca usada en un alojamiento de terceros', () => {
  for (const url of ['https://paypal.github.io/', 'https://paypal.web.app/', 'https://netflix.pages.dev/',
    'https://mercadolibre.netlify.app/', 'https://paypal.s3.amazonaws.com/entrar']) {
    assert.ok(ids(url).includes('marca-en-subdominio'), url);
  }
  assert.deepEqual(ids('https://alguien.github.io/'), ['alojamiento-gratuito']);
});

test('una dirección hostil enorme no congela el análisis', () => {
  const inicio = performance.now();
  detectarURL('https://' + 'a.'.repeat(20000) + 'com/', datos);
  detectarURL('https://ejemplo.com/' + 'a/'.repeat(2500000), datos);
  assert.ok(performance.now() - inicio < 1000);
});

test('un mismo engaño en el nombre no se puntúa dos veces', () => {
  const nombres = ids('https://paypa1-login.com/').filter((i) => ['typosquatting', 'combosquatting'].includes(i));
  assert.equal(nombres.length, 1);
});

test('cada señal cumple el formato de la especificación', () => {
  const senales = detectarURL('http://paypal.com@mercadolibre-ayuda.xyz/', datos);
  assert.ok(senales.length >= 2);
  for (const s of senales) {
    for (const campo of ['id', 'titulo', 'explicacion', 'evidencia', 'peso', 'confianza', 'attack', 'categoria']) {
      assert.ok(s[campo] !== undefined, `${s.id} sin ${campo}`);
    }
  }
});

test('entradas inválidas devuelven lista vacía', () => {
  for (const url of ['', 'hola', 'chrome://extensions', 'file:///c:/x', 'data:text/html,x']) {
    assert.deepEqual(detectarURL(url, datos), [], url);
  }
});

test('detecta texto distinto del destino', () => {
  const caso = { texto: 'www.mercadolibre.com.ar', href: 'https://ejemplo-falso.com/ml' };
  assert.equal(detectarTextoVsDestino(caso, datos)[0].id, 'texto-vs-destino');
});

test('texto y destino coherentes o sin dominio no generan señal', () => {
  const casos = [
    { texto: 'Haz clic aquí', href: 'https://ejemplo.com/' },
    { texto: 'paypal.com', href: 'https://www.paypal.com/signin' },
    { texto: 'google.com', href: 'https://www.google.com.ar/' },
    { texto: 'informe.zip', href: 'https://ejemplo.com/informe.zip' },
    { texto: 'node.js', href: 'https://ejemplo.com/' },
    { texto: 'ana@ejemplo.com', href: 'https://otro.com/' },
    { texto: 'ASP.NET', href: 'https://ejemplo.com/' },
    { texto: 'main.rs', href: 'https://ejemplo.com/' },
  ];
  for (const c of casos) assert.deepEqual(detectarTextoVsDestino(c, datos), [], c.texto);
});

test('detecta redirecciones encadenadas', () => {
  const cadena = ['https://bit.ly/x', 'https://uno-ejemplo.com/', 'https://dos-ejemplo.com/'];
  assert.equal(detectarRedirecciones(cadena, datos)[0].id, 'redirecciones-encadenadas');
});

test('una redirección normal no genera señal', () => {
  assert.deepEqual(detectarRedirecciones(['http://paypal.com/', 'https://www.paypal.com/'], datos), []);
});
