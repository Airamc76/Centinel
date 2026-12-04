// Prueba la extensión instalada en un Chromium real: clic en el ícono, permisos, panel lateral,
// insignia, menú del clic derecho y navegación. La red está simulada: nada sale a internet.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { ABIERTO, GMAIL, LISTA, ORIGINAL, PAGINAS_GMAIL } from './fixtures/gmail.js';

const EXTENSION = fileURLToPath(new URL('../ext', import.meta.url));
const SITIO = 'https://paypa1-seguro.xyz/ingreso';
const PAGINAS = {
  [SITIO]: `<title>PayPal - Iniciar sesión</title><img name="title" alt=""><img name="querySelectorAll" alt="">
    <h1>Confirma tu cuenta</h1><p>Tu cuenta será suspendida.</p>
    <form action="https://colector-datos.top/p.php"><input name="action"><input type="password" aria-label="Contraseña"><button>Entrar</button></form>
    <a id="trampa" href="https://paypa1-seguro.xyz/otro">www.paypal.com</a>
    <script>document.title = document.title;</script>`,
  'https://otro-origen.example/': '<title>Otra página</title><p>Nada especial.</p>',
};

let contexto;
let fondo;
let cdp;
let idExtension;
let perfil;
const errores = [];

before(async () => {
  perfil = mkdtempSync(join(tmpdir(), 'centinel-'));
  contexto = await chromium.launchPersistentContext(perfil, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, '--enable-unsafe-extension-debugging'],
  });
  await contexto.route('http*://**/*', (ruta) => {
    const direccion = ruta.request().url().split('#')[0];
    const html = PAGINAS[direccion] ?? PAGINAS_GMAIL[direccion];
    return html ? ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : ruta.abort();
  });
  fondo = contexto.serviceWorkers()[0] ?? await contexto.waitForEvent('serviceworker', { timeout: 15000 });
  fondo.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  idExtension = new URL(fondo.url()).host;
  cdp = await contexto.browser().newBrowserCDPSession();
});

after(async () => {
  await contexto?.close();
  rmSync(perfil, { recursive: true, force: true });
});

async function abrir(url) {
  const pagina = await contexto.newPage();
  await pagina.goto(url);
  await pagina.bringToFront();
  const id = await fondo.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
  return { pagina, id };
}

const estadoDe = (id) => fondo.evaluate(async (k) => (await chrome.storage.session.get(k))[k] ?? null, `pestana:${id}`);
const insigniaDe = (id) => fondo.evaluate((tabId) => chrome.action.getBadgeText({ tabId }), id);

async function esperar(leer, condicion, que) {
  const limite = Date.now() + 8000;
  let valor;
  do {
    valor = await leer();
    if (condicion(valor)) return valor;
    await new Promise((r) => setTimeout(r, 100));
  } while (Date.now() < limite);
  assert.fail(`${que}: ${JSON.stringify(valor)?.slice(0, 300)}`);
}
const esperarEstado = (id, nombre) => esperar(() => estadoDe(id), (e) => e?.estado === nombre, `esperaba ${nombre}`);

const objetivos = async () => (await cdp.send('Target.getTargets', { filter: [{}] })).targetInfos;

/** Clic real en el ícono: es lo que concede activeTab. */
async function pulsarIcono(url) {
  const destino = (await objetivos()).find((t) => t.type === 'tab' && t.url === url);
  await cdp.send('Extensions.triggerAction', { id: idExtension, targetId: destino.targetId });
}

/** Ejecuta código dentro del panel lateral de verdad, que Playwright no expone como página. */
async function enElPanel(expresion) {
  const panel = await esperar(
    async () => (await objetivos()).find((t) => t.url === `chrome-extension://${idExtension}/panel.html`),
    Boolean, 'el panel lateral no se abrió');
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: panel.targetId, flatten: false });
  const respuesta = new Promise((resolver) => {
    const recibir = (e) => {
      const mensaje = JSON.parse(e.message);
      if (e.sessionId !== sessionId || mensaje.id !== 1) return;
      cdp.off('Target.receivedMessageFromTarget', recibir);
      resolver(mensaje.result.result.value);
    };
    cdp.on('Target.receivedMessageFromTarget', recibir);
  });
  await cdp.send('Target.sendMessageToTarget', {
    sessionId, message: JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: expresion, returnByValue: true } }),
  });
  const valor = await respuesta;
  await cdp.send('Target.detachFromTarget', { sessionId });
  return valor;
}

async function abrirPanelComoPagina(id) {
  const panel = await contexto.newPage();
  const fallos = [];
  panel.on('pageerror', (e) => fallos.push(e.message));
  panel.on('console', (m) => m.type() === 'error' && fallos.push(m.text()));
  await panel.setViewportSize({ width: 360, height: 800 });
  await panel.goto(`chrome-extension://${idExtension}/panel.html?pestana=${id}`);
  return { panel, fallos };
}

test('la extensión carga y crea el menú del clic derecho', async () => {
  assert.match(fondo.url(), /src\/fondo\.js$/);
  await esperar(() => fondo.evaluate(() => chrome.contextMenus.update('analizar-enlace', {}).then(() => true, () => false)),
    Boolean, 'no existe el menú');
});

test('sin clic en el ícono no puede leer la página', async () => {
  const { pagina, id } = await abrir(SITIO);
  const { panel } = await abrirPanelComoPagina(id);
  await panel.getByRole('button', { name: 'Analizar esta pestaña' }).click();
  await esperarEstado(id, 'sin-permiso');
  await panel.getByRole('heading', { name: 'Falta tu permiso para esta pestaña' }).waitFor();
  await panel.close();
  await pagina.close();
});

test('un clic en el ícono analiza, marca la insignia y abre el panel lateral', async () => {
  const { pagina, id } = await abrir(SITIO);
  await pulsarIcono(SITIO);
  const { resultado } = await esperarEstado(id, 'listo');
  assert.equal(resultado.nivel.id, 'critico', JSON.stringify(resultado.senales.map((s) => s.id)));
  const ids = resultado.senales.map((s) => s.id);
  for (const esperado of ['formulario-credenciales-externo', 'marca-suplantada', 'typosquatting', 'texto-vs-destino']) {
    assert.ok(ids.includes(esperado), `falta ${esperado} en ${ids}`);
  }
  await esperar(() => insigniaDe(id), (t) => t === 'CRIT', 'insignia');
  await esperar(() => enElPanel('document.querySelector("h2")?.textContent'), (t) => t === 'Riesgo crítico', 'panel lateral');
  assert.equal(await enElPanel('document.fonts.check("600 16px \\"IBM Plex Sans\\"")'), true);

  // Contenido, teclado y repetición, sobre la misma interfaz a 360 px.
  const { panel, fallos } = await abrirPanelComoPagina(id);
  await panel.getByRole('heading', { name: 'Riesgo crítico' }).waitFor();
  assert.equal(await panel.locator('.senales > li').count(), resultado.senales.length);
  const primera = panel.locator('.senal').first();
  await primera.locator('summary').focus();
  await panel.keyboard.press('Enter');
  assert.equal(await primera.getAttribute('open'), '');
  assert.match(await primera.locator('.tecnica').first().getAttribute('href'), /^https:\/\/attack\.mitre\.org\/techniques\/T\d{4}\//);
  // textContent incluye el detalle de las señales cerradas.
  assert.doesNotMatch(await panel.locator('main').textContent(), /\[object |undefined|\bnull\b/);
  assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(fallos, []);
  await panel.close();

  // El permiso sigue vigente en esa pestaña: se puede repetir desde el panel.
  const anterior = await estadoDe(id);
  const { panel: otro } = await abrirPanelComoPagina(id);
  await otro.getByRole('button', { name: 'Analizar de nuevo' }).click();
  await esperarEstado(id, 'listo');
  assert.equal((await estadoDe(id)).resultado.puntaje, anterior.resultado.puntaje);
  await otro.close();
  await pagina.close();
});

test('un marco que carga después no borra el resultado; navegar a otro sitio sí', async () => {
  const { pagina, id } = await abrir(SITIO);
  await pulsarIcono(SITIO);
  await esperarEstado(id, 'listo');
  await pagina.evaluate(() => {
    const marco = document.createElement('iframe');
    marco.src = 'https://otro-origen.example/';
    document.body.append(marco);
  });
  await pagina.waitForTimeout(800);
  assert.equal((await estadoDe(id))?.estado, 'listo');

  await pagina.goto('https://otro-origen.example/');
  await esperar(() => estadoDe(id), (e) => e === null, 'el resultado viejo sigue');
  await esperar(() => insigniaDe(id), (t) => t === '', 'la insignia vieja sigue');
  await pagina.close();
});

test('analizar un enlace con el clic derecho no lo abre', async () => {
  const { pagina, id } = await abrir(SITIO);
  await pulsarIcono(SITIO);
  await esperarEstado(id, 'listo');
  const pedidos = [];
  contexto.on('request', (r) => pedidos.push(r.url()));
  // El menú nativo no se puede pulsar desde una prueba: se dispara su evento.
  await fondo.evaluate(async (tabId) => {
    const pestana = await chrome.tabs.get(tabId);
    chrome.contextMenus.onClicked.dispatch(
      { menuItemId: 'analizar-enlace', linkUrl: 'https://paypa1-seguro.xyz/otro', frameId: 0 }, pestana);
  }, id);
  const estado = await esperar(() => estadoDe(id), (e) => e?.tipo === 'enlace' && e.estado === 'listo', 'enlace');
  assert.ok(estado.resultado.senales.some((s) => s.id === 'texto-vs-destino'), 'no leyó el texto del enlace');
  assert.deepEqual(pedidos.filter((u) => u.includes('/otro')), []);
  const { panel } = await abrirPanelComoPagina(id);
  await panel.getByText('Enlace analizado sin abrirlo').waitFor();
  await panel.close();
  await pagina.close();
});

test('las páginas internas del navegador se informan como no analizables', async () => {
  const { pagina, id } = await abrir('chrome://version/');
  await pulsarIcono('chrome://version/');
  await esperarEstado(id, 'no-analizable');
  await pagina.close();
});

test('al cerrar una pestaña se borra su resultado', async () => {
  const { pagina, id } = await abrir(SITIO);
  await pulsarIcono(SITIO);
  await esperarEstado(id, 'listo');
  await pagina.close();
  await esperar(() => estadoDe(id), (e) => e === null, 'quedó guardado');
});

// Al desarrollar, el panel puede leer archivos nuevos mientras el proceso de fondo sigue con los anteriores.
test('el panel dibuja un resultado guardado por una versión anterior', async () => {
  const { pagina, id } = await abrir('https://otro-origen.example/');
  await fondo.evaluate((k) => chrome.storage.session.set({ [k]: {
    estado: 'listo', tipo: 'pagina',
    resultado: {
      analizable: true, url: 'https://otro-origen.example/', dominio: 'otro-origen.example',
      puntaje: 35, nivel: { id: 'medio' }, confianza: 'alta', ajuste: null,
      senales: [{ id: 'x', titulo: 'Señal antigua', explicacion: 'x', evidencia: {}, peso: 35, aporte: 35, confianza: 'alta', attack: [] }],
    },
  } }), `pestana:${id}`);
  const panel = await contexto.newPage();
  const fallos = [];
  panel.on('pageerror', (e) => fallos.push(e.message));
  await panel.goto(`chrome-extension://${idExtension}/panel.html?pestana=${id}`);
  await panel.getByRole('heading', { name: 'Riesgo medio' }).waitFor({ timeout: 5000 }).catch(() => {});
  assert.deepEqual(fallos, []);
  assert.match(await panel.locator('main').textContent(), /Señal antigua/);
  await panel.close();
  await pagina.close();
});

test('activar las listas las descarga, y el análisis avisa de la página y de sus terceros', async () => {
  const url = 'https://reportada-de-prueba.com/';
  PAGINAS[url] = '<title>Portada</title><p>Texto sin nada raro.</p>';
  const relleno = Array.from({ length: 21000 }, (_, i) => `relleno-${i}.invalid`).join('\n');
  const tercero = 'https://pagina-con-tercero.com/';
  PAGINAS[tercero] = '<title>Portada</title><p>Nada raro.</p><script src="https://cdn.codigo-malo-de-prueba.com/a.js"></script>';
  let descargas = 0;
  const servirLista = (ruta) => {
    descargas++;
    const url = ruta.request().url();
    const extra = url.includes('Phishing-Database') ? 'reportada-de-prueba.com'
      : url.includes('tif.mini') ? 'codigo-malo-de-prueba.com' : '';
    return ruta.fulfill({ contentType: 'text/plain', headers: { 'access-control-allow-origin': '*' }, body: `${relleno}\n${extra}\n` });
  };
  await contexto.route('https://raw.githubusercontent.com/**', servirLista);
  await contexto.route('https://malware-filter.gitlab.io/**', servirLista);
  const panel = await contexto.newPage();
  await panel.goto(`chrome-extension://${idExtension}/panel.html`);
  const interruptor = panel.getByRole('switch', { name: 'Comparar con listas públicas de amenazas' });
  assert.equal(await interruptor.isChecked(), false);
  await interruptor.check();
  await panel.getByText(/^Activadas: 126\D?002 entradas de 6 listas/).waitFor();
  assert.equal(descargas, 6);
  await panel.getByRole('button', { name: 'Actualizar ahora' }).click();
  await panel.getByText(/^Activadas: 126\D?002/).waitFor();
  await esperar(() => descargas, (n) => n === 12, 'no actualizó');

  const { pagina, id } = await abrir(url);
  await pulsarIcono(url);
  const { resultado } = await esperarEstado(id, 'listo');
  assert.deepEqual(resultado.senales.map((s) => s.id), ['en-lista-de-phishing']);
  assert.equal(resultado.nivel.id, 'alto');
  const { panel: detalle, fallos } = await abrirPanelComoPagina(id);
  await detalle.getByText('Investigar en otras fuentes').click();
  assert.equal(await detalle.getByRole('link', { name: /VirusTotal/ }).getAttribute('href'), 'https://www.virustotal.com/gui/domain/reportada-de-prueba.com');
  assert.deepEqual(fallos, []);
  await detalle.close();

  const otra = await abrir(tercero);
  await pulsarIcono(tercero);
  const conTercero = (await esperarEstado(otra.id, 'listo')).resultado;
  assert.deepEqual(conTercero.senales.map((s) => s.id), ['recurso-de-amenaza']);
  await otra.pagina.close();

  await panel.bringToFront();
  await interruptor.uncheck();
  await panel.getByText(/^Desactivadas/).waitFor();
  await pagina.bringToFront();
  await pulsarIcono(url);
  await esperar(() => estadoDe(id), (e) => e?.estado === 'listo' && e.resultado.puntaje === 0, 'siguió usando la lista');
  assert.equal(descargas, 12);
  await panel.close();
  await pagina.close();
});

test('las consultas en línea vienen apagadas; activadas, avisan de un bloqueo del DNS', async () => {
  const url = 'https://bloqueada-de-prueba.com/';
  PAGINAS[url] = '<title>Portada</title><p>Texto sin nada raro.</p>';
  // El proceso de fondo no pasa por la red simulada: se reemplaza su fetch para los dos servicios.
  await fondo.evaluate(() => {
    const real = globalThis.fetch;
    globalThis.consultados = [];
    globalThis.fetch = (destino, opciones) => {
      const texto = String(destino);
      if (!texto.startsWith('https://')) return real(destino, opciones);
      globalThis.consultados.push(texto);
      return Promise.resolve(new Response(JSON.stringify(texto.includes('dns-query')
        ? { Answer: [{ data: '0.0.0.0' }], Comment: ['EDE(16): Censored'] }
        : { events: [{ eventAction: 'registration', eventDate: new Date(Date.now() - 5 * 864e5).toISOString() }] })));
    };
  });
  const { pagina, id } = await abrir(url);
  await pulsarIcono(url);
  assert.equal((await esperarEstado(id, 'listo')).resultado.puntaje, 0);
  assert.deepEqual(await fondo.evaluate(() => globalThis.consultados), []);

  const panel = await contexto.newPage();
  await panel.goto(`chrome-extension://${idExtension}/panel.html`);
  await panel.getByRole('switch', { name: 'Consultar servicios en línea' }).check();
  await panel.getByText(/^Activadas/).waitFor();
  await pagina.bringToFront();
  await pulsarIcono(url);
  const { resultado } = await esperar(() => estadoDe(id), (e) => e?.estado === 'listo' && e.resultado.puntaje > 0, 'no consultó');
  assert.deepEqual(resultado.senales.map((s) => s.id).sort(), ['bloqueado-por-dns', 'dominio-nuevo']);
  assert.equal(resultado.nivel.id, 'critico');
  assert.equal((await fondo.evaluate(() => globalThis.consultados)).length, 2);

  await panel.bringToFront();
  await panel.getByRole('switch', { name: 'Consultar servicios en línea' }).uncheck();
  await panel.getByText(/^Desactivadas/).waitFor();
  await panel.close();
  await pagina.close();
});

test('confiar en un sitio corrige el resultado, pide confirmar si es grave y se puede deshacer', async () => {
  const { pagina, id } = await abrir(SITIO);
  await pulsarIcono(SITIO);
  const antes = (await esperarEstado(id, 'listo')).resultado;
  const { panel, fallos } = await abrirPanelComoPagina(id);
  await panel.getByRole('button', { name: 'Confiar en este sitio' }).click();
  // Con riesgo alto no basta un clic.
  assert.deepEqual(await fondo.evaluate(async () => (await chrome.storage.local.get('confianza')).confianza ?? []), []);
  await panel.getByRole('button', { name: 'Sí, confiar' }).click();
  const despues = await esperar(() => estadoDe(id), (e) => e?.estado === 'listo' && e.resultado.confianza.guardada, 'no volvió a analizar');
  assert.ok(despues.resultado.puntaje < antes.puntaje);
  await panel.getByRole('heading', { name: 'Sitio de confianza' }).waitFor();
  await panel.getByRole('button', { name: 'Dejar de confiar en paypa1-seguro.xyz' }).click();
  await panel.getByRole('heading', { name: 'Sitios de confianza' }).waitFor({ state: 'hidden' });
  await panel.getByRole('button', { name: 'Analizar de nuevo' }).click();
  await esperar(() => estadoDe(id), (e) => e?.estado === 'listo' && e.resultado.puntaje === antes.puntaje, 'siguió confiando');
  assert.deepEqual(fallos, []);
  await panel.close();
  await pagina.close();
});

const CORREO = fileURLToPath(new URL('./fixtures/correos/practica-sospechoso.eml', import.meta.url));

test('un correo .eml se analiza en el panel y su informe se copia y se descarga', async () => {
  const { pagina, id } = await abrir(SITIO);
  const { panel, fallos } = await abrirPanelComoPagina(id);
  const pedidos = [];
  panel.on('request', (r) => r.url().startsWith('http') && pedidos.push(r.url()));
  await panel.locator('#correo-archivo').setInputFiles(CORREO);
  await panel.getByRole('heading', { name: 'Riesgo crítico' }).waitFor();
  const texto = await panel.locator('main').textContent();
  for (const parte of ['Archivo analizado sin abrir', 'factura.pdf.exe', 'DMARC', 'SHA-256', 'T1566.001']) assert.ok(texto.includes(parte), parte);
  assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);

  await panel.getByRole('button', { name: 'Copiar informe' }).click();
  await panel.getByText(/^Informe copiado/).waitFor();
  const [descarga] = await Promise.all([panel.waitForEvent('download'), panel.getByRole('button', { name: 'JSON' }).click()]);
  assert.match(descarga.suggestedFilename(), /^centinel-example\.net-\d{8}-\d{4}\.json$/);
  const informe = JSON.parse(readFileSync(await descarga.path(), 'utf8'));
  assert.equal(informe.tipo, 'correo');
  assert.ok(informe.ioc.some((i) => i.tipo === 'sha256'));

  await panel.getByRole('button', { name: 'Volver a la pestaña' }).click();
  await panel.getByRole('heading', { name: 'Sin analizar' }).waitFor();
  await panel.locator('#correo-archivo').setInputFiles({ name: 'nota.eml', mimeType: 'message/rfc822', buffer: Buffer.from('hola') });
  await panel.getByRole('heading', { name: 'No se pudo leer el correo' }).waitFor();
  // Al pedir el análisis de la pestaña, el panel vuelve a mostrarla.
  await pagina.bringToFront();
  await pulsarIcono(SITIO);
  await panel.getByRole('heading', { name: 'Riesgo crítico' }).waitFor();
  await panel.getByRole('button', { name: 'Analizar de nuevo' }).waitFor();
  assert.deepEqual(pedidos, []);
  assert.deepEqual(fallos, []);
  await panel.close();
  await pagina.close();
});

test('en Gmail, el ícono analiza el mensaje abierto sin descargarlo', async () => {
  const { pagina, id } = await abrir(ABIERTO);
  await pagina.getByText('Entra hoy mismo').waitFor();
  await pulsarIcono(ABIERTO);
  const estado = await esperarEstado(id, 'listo');
  assert.equal(estado.tipo, 'correo');
  const { correo, senales } = estado.resultado;
  assert.equal(correo.origen, 'bandeja');
  // Lo que el cuerpo imita no cuenta como remitente ni como adjunto.
  assert.equal(correo.de.direccion, 'avisos@correo-seguro.xyz');
  assert.deepEqual(correo.adjuntos.map((a) => a.nombre), ['factura.pdf.exe']);
  for (const senal of ['correo-remitente-suplanta-marca', 'correo-adjunto-disfrazado', 'texto-vs-destino']) {
    assert.ok(senales.some((s) => s.id === senal), senal);
  }
  await esperar(() => insigniaDe(id), (t) => t === 'CRIT', 'sin insignia');
  const { panel, fallos } = await abrirPanelComoPagina(id);
  await panel.getByText('Correo abierto en Gmail, analizado sin descargarlo').waitFor();
  await panel.getByRole('button', { name: 'Analizar de nuevo' }).waitFor();
  assert.ok(!(await panel.locator('main').textContent()).includes('SPF:'));
  assert.deepEqual(fallos, []);
  await panel.close();

  // Al salir del mensaje, el resultado deja de valer aunque el documento sea el mismo.
  await pagina.bringToFront();
  await pagina.evaluate(() => { location.hash = '#inbox'; });
  await esperar(() => estadoDe(id), (e) => e === null, 'conservó el resultado de otro mensaje');
  await pagina.close();
});

test('en Gmail sin un mensaje abierto lo dice, y en "Mostrar original" revisa la autenticación', async () => {
  const lista = await abrir(LISTA);
  await pulsarIcono(LISTA);
  await esperarEstado(lista.id, 'sin-correo');
  const { panel, fallos } = await abrirPanelComoPagina(lista.id);
  await panel.getByRole('heading', { name: 'No encontré un correo abierto' }).waitFor();
  assert.deepEqual(fallos, []);
  await panel.close();
  await lista.pagina.close();

  const original = await abrir(ORIGINAL);
  await pulsarIcono(ORIGINAL);
  const estado = await esperarEstado(original.id, 'listo');
  assert.equal(estado.resultado.correo.origen, 'original');
  assert.equal(estado.resultado.correo.autenticacion.dmarc, 'fail');
  assert.match(estado.resultado.correo.adjuntos[0].sha256, /^[0-9a-f]{64}$/);
  await original.pagina.close();
});

test('el mensaje original se puede pegar en el panel, sin archivos', async () => {
  const { pagina, id } = await abrir(SITIO);
  const { panel, fallos } = await abrirPanelComoPagina(id);
  await panel.getByText('Pegar el mensaje o usar un archivo').click();
  const caja = panel.getByRole('textbox', { name: 'Mensaje original' });
  await caja.fill('esto no es un correo');
  await panel.getByRole('button', { name: 'Analizar texto pegado' }).click();
  await panel.getByText(/^No parece el mensaje original/).waitFor();
  await caja.fill(readFileSync(CORREO, 'utf8'));
  await panel.getByRole('button', { name: 'Analizar texto pegado' }).click();
  await panel.getByRole('heading', { name: 'Riesgo crítico' }).waitFor();
  await panel.getByText('Texto pegado, analizado sin abrir enlaces ni adjuntos').waitFor();
  assert.equal(await caja.inputValue(), '');
  assert.equal(await panel.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  assert.deepEqual(fallos, []);
  await panel.close();
  await pagina.close();
});

// Estos avisos solo aparecen en la página de errores de Chrome: se leen directamente del proceso de fondo.
test('cerrar pestañas, incluso a mitad de un análisis, no deja errores en Chrome', async () => {
  const destino = (await objetivos()).find((t) => t.type === 'service_worker' && t.url.includes(idExtension));
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: destino.targetId, flatten: false });
  const avisos = [];
  const recibir = (e) => {
    const mensaje = JSON.parse(e.message);
    if (e.sessionId === sessionId && mensaje.method === 'Log.entryAdded') avisos.push(mensaje.params.entry.text);
  };
  cdp.on('Target.receivedMessageFromTarget', recibir);
  await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id: 1, method: 'Log.enable' }) });
  await new Promise((r) => setTimeout(r, 500));
  avisos.length = 0;

  const { pagina } = await abrir(SITIO);
  await pagina.close();
  const otra = await abrir(SITIO);
  await pulsarIcono(SITIO);
  await otra.pagina.close();
  await new Promise((r) => setTimeout(r, 1500));
  cdp.off('Target.receivedMessageFromTarget', recibir);
  await cdp.send('Target.detachFromTarget', { sessionId });
  assert.deepEqual(avisos.filter((a) => /lastError|No tab with id/.test(a)), []);
});

test('el proceso de fondo no registró errores', () => {
  assert.deepEqual(errores, []);
});

test('el código de la extensión no hace pedidos a la red', () => {
  for (const archivo of ['fondo.js', 'automatico.js', 'analizar.js', 'panel.js', 'vista.js', 'investigar.js']) {
    assert.doesNotMatch(readFileSync(join(EXTENSION, 'src', archivo), 'utf8'), /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\b/, archivo);
  }
});
