// Prueba el análisis automático en un Chromium real. El diálogo de permiso de Chrome no se puede
// aceptar desde una prueba, así que se carga una copia de la extensión con el permiso ya concedido.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { ABIERTO, LISTA, PAGINAS_GMAIL } from './fixtures/gmail.js';

const PELIGROSA = 'https://paypa1-seguro.xyz/ingreso';
const TRANQUILA = 'https://jardin-de-ejemplo.com/';
const PAGINAS = {
  [PELIGROSA]: `<title>PayPal - Iniciar sesión</title><h1>Confirma tu cuenta</h1><p>Tu cuenta será suspendida.</p>
    <form action="https://colector-datos.top/p.php"><input type="password" aria-label="Contraseña"></form>`,
  [TRANQUILA]: '<title>Jardín</title><h1>Plantas de interior</h1><p>Riego y luz.</p>',
};

let contexto;
let fondo;
let idExtension;
let carpeta;

before(async () => {
  carpeta = mkdtempSync(join(tmpdir(), 'centinel-auto-'));
  const copia = join(carpeta, 'ext');
  cpSync(fileURLToPath(new URL('../ext', import.meta.url)), copia, { recursive: true });
  const manifest = JSON.parse(readFileSync(join(copia, 'manifest.json'), 'utf8'));
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  writeFileSync(join(copia, 'manifest.json'), JSON.stringify(manifest));
  contexto = await chromium.launchPersistentContext(join(carpeta, 'perfil'), {
    channel: 'chromium',
    args: [`--disable-extensions-except=${copia}`, `--load-extension=${copia}`],
  });
  await contexto.route('http*://**/*', (ruta) => {
    const direccion = ruta.request().url().split('#')[0];
    const html = PAGINAS[direccion] ?? PAGINAS_GMAIL[direccion];
    return html ? ruta.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : ruta.abort();
  });
  fondo = contexto.serviceWorkers()[0] ?? await contexto.waitForEvent('serviceworker', { timeout: 15000 });
  idExtension = new URL(fondo.url()).host;
  // Cuenta cuántas veces empieza un análisis.
  await fondo.evaluate(() => {
    globalThis.analisis = 0;
    chrome.storage.session.onChanged.addListener((cambios) => {
      for (const c of Object.values(cambios)) if (c.newValue?.estado === 'analizando') globalThis.analisis++;
    });
  });
});

after(async () => {
  await contexto?.close();
  rmSync(carpeta, { recursive: true, force: true });
});

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function abrir(url) {
  const pagina = await contexto.newPage();
  await pagina.goto(url);
  await pagina.bringToFront();
  const id = await fondo.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
  return { pagina, id };
}
const estadoDe = (id) => fondo.evaluate(async (k) => (await chrome.storage.session.get(k))[k] ?? null, `pestana:${id}`);
const iconoDe = (id) => fondo.evaluate(async (tabId) => ({
  insignia: await chrome.action.getBadgeText({ tabId }), titulo: await chrome.action.getTitle({ tabId }),
}), id);

async function esperar(leer, condicion, que) {
  const limite = Date.now() + 8000;
  let valor;
  do {
    valor = await leer();
    if (condicion(valor)) return valor;
    await pausa(100);
  } while (Date.now() < limite);
  assert.fail(`${que}: ${JSON.stringify(valor)?.slice(0, 300)}`);
}

async function conmutar(encender, nombre = 'Analizar cada página al abrirla') {
  const panel = await contexto.newPage();
  const fallos = [];
  panel.on('pageerror', (e) => fallos.push(e.message));
  await panel.goto(`chrome-extension://${idExtension}/panel.html`);
  const interruptor = panel.getByRole('switch', { name: nombre });
  // El panel lee el estado guardado de forma asíncrona: en un equipo lento el interruptor aparece
  // apagado un instante aunque esté activado. Se espera a que refleje el estado antes de comprobarlo.
  await esperar(() => interruptor.isChecked(), (marcado) => marcado === !encender, 'el interruptor no mostró su estado inicial');
  await interruptor.focus();
  await panel.keyboard.press('Space');
  await panel.getByText(encender ? /^Activado/ : /^Desactivado/).waitFor();
  assert.equal(await interruptor.isChecked(), encender);
  assert.deepEqual(fallos, []);
  await panel.close();
}

test('viene apagado: aun con permiso, no analiza sin que lo actives', async () => {
  const { pagina, id } = await abrir(PELIGROSA);
  await pausa(2000);
  assert.equal(await estadoDe(id), null);
  await pagina.close();
});

test('activado, advierte en el ícono al abrir una página peligrosa, sin ningún clic', async () => {
  await conmutar(true);
  const { pagina, id } = await abrir(PELIGROSA);
  const estado = await esperar(() => estadoDe(id), (e) => e?.estado === 'listo', 'no analizó');
  assert.equal(estado.resultado.nivel.id, 'critico');
  await esperar(() => iconoDe(id), (i) => i.insignia === 'CRIT' && /advertencia/.test(i.titulo), 'sin advertencia');

  // Un marco que carga después no repite el análisis.
  const antes = await fondo.evaluate(() => globalThis.analisis);
  await pagina.evaluate((url) => {
    const marco = document.createElement('iframe');
    marco.src = url;
    document.body.append(marco);
  }, TRANQUILA);
  await pausa(2000);
  assert.equal(await fondo.evaluate(() => globalThis.analisis), antes);

  // Al pasar a una página sin señales, la advertencia desaparece.
  await pagina.goto(TRANQUILA);
  await esperar(() => estadoDe(id), (e) => e?.estado === 'listo' && e.resultado.puntaje === 0, 'no volvió a analizar');
  await esperar(() => iconoDe(id), (i) => i.insignia === '–' && !/advertencia/.test(i.titulo), 'sigue la advertencia');
  await pagina.close();
});

test('una pestaña en segundo plano se analiza recién cuando la miras', async () => {
  const { pagina } = await abrir(TRANQUILA);
  const id = await fondo.evaluate(async (url) => (await chrome.tabs.create({ url, active: false })).id, PELIGROSA);
  await pausa(2500);
  assert.equal(await estadoDe(id), null);
  await fondo.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), id);
  await esperar(() => estadoDe(id), (e) => e?.estado === 'listo', 'no analizó al mirarla');

  // Volver a una pestaña ya revisada no repite el trabajo.
  const antes = await fondo.evaluate(() => globalThis.analisis);
  await pagina.bringToFront();
  await pausa(1500);
  await fondo.evaluate((tabId) => chrome.tabs.update(tabId, { active: true }), id);
  await pausa(1500);
  assert.equal(await fondo.evaluate(() => globalThis.analisis), antes);
  await fondo.evaluate((tabId) => chrome.tabs.remove(tabId), id);
  await pagina.close();
});

test('al desactivarlo deja de analizar', async () => {
  await conmutar(false);
  const { pagina, id } = await abrir(PELIGROSA);
  await pausa(2000);
  assert.equal(await estadoDe(id), null);
  await pagina.close();
});

const CORREOS = 'Revisar los correos de Gmail al abrirlos';

test('con la revisión de correos, abrir un mensaje en Gmail basta para advertir', async () => {
  await conmutar(true, CORREOS);
  const { pagina, id } = await abrir(LISTA);
  await pausa(3500);
  assert.equal(await estadoDe(id), null);

  await pagina.evaluate((url) => { location.href = url; }, ABIERTO);
  const estado = await esperar(() => estadoDe(id), (e) => e?.estado === 'listo', 'no revisó el mensaje');
  assert.equal(estado.resultado.correo.origen, 'bandeja');
  await esperar(() => iconoDe(id), (i) => i.insignia === 'CRIT' && /advertencia/.test(i.titulo), 'sin advertencia');

  await pagina.evaluate(() => { location.hash = '#inbox'; });
  await esperar(() => estadoDe(id), (e) => e === null, 'conservó el mensaje anterior');
  await esperar(() => iconoDe(id), (i) => i.insignia === '', 'sigue la advertencia');
  await pagina.close();

  // Solo mira la bandeja: las demás páginas siguen sin leerse.
  const otra = await abrir(PELIGROSA);
  await pausa(2000);
  assert.equal(await estadoDe(otra.id), null);
  await otra.pagina.close();
});

test('al desactivar la revisión de correos deja de mirar la bandeja', async () => {
  await conmutar(false, CORREOS);
  const { pagina, id } = await abrir(ABIERTO);
  await pausa(2500);
  assert.equal(await estadoDe(id), null);
  await pagina.close();
});
