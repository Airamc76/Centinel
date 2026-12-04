// Proceso de fondo: recibe el clic en el ícono y el menú del clic derecho, analiza y guarda el resultado.
import { analizarEnlace, analizarPagina } from './analizar.js';
import { cargarDatos } from './cargar-datos.js';
import { claveDe, INSIGNIAS } from './estado.js';
import { extraerPagina, textoDelEnlace } from './extraer-pagina.js';

const MENU_ENLACE = 'analizar-enlace';
const turnos = new Map();

function nuevoTurno(idPestana) {
  const turno = (turnos.get(idPestana) ?? 0) + 1;
  turnos.set(idPestana, turno);
  return () => turnos.get(idPestana) === turno;
}

async function pintarInsignia(idPestana, estado) {
  const nivel = estado?.tipo === 'pagina' ? estado.resultado?.nivel : null;
  const insignia = nivel ? INSIGNIAS[nivel.id] : null;
  await chrome.action.setBadgeText({ tabId: idPestana, text: insignia?.texto ?? '' });
  if (insignia) {
    await chrome.action.setBadgeBackgroundColor({ tabId: idPestana, color: insignia.color });
    await chrome.action.setBadgeTextColor({ tabId: idPestana, color: '#FFFFFF' });
  }
  await chrome.action.setTitle({
    tabId: idPestana,
    title: nivel
      ? `Centinel: nivel ${nivel.nombre} (${estado.resultado.puntaje} de 100)`
      : 'Analizar esta pestaña con Centinel',
  });
}

async function guardar(idPestana, estado) {
  await chrome.storage.session.set({ [claveDe(idPestana)]: estado });
  // La pestaña puede haberse cerrado mientras se analizaba.
  await pintarInsignia(idPestana, estado).catch(() => {});
}

async function olvidar(idPestana) {
  turnos.delete(idPestana);
  await chrome.storage.session.remove(claveDe(idPestana));
  await pintarInsignia(idPestana, null).catch(() => {});
}

function motivoDelFallo(error, url) {
  if (/gallery|chrome:\/\/|chrome-extension|error page|cannot be scripted/i.test(error.message)) return 'no-analizable';
  if (/cannot access|permission/i.test(error.message)) return url ? 'no-analizable' : 'sin-permiso';
  return 'error';
}

async function analizarPestana(idPestana, url) {
  const vigente = nuevoTurno(idPestana);
  await guardar(idPestana, { estado: 'analizando', tipo: 'pagina' });
  let estado;
  try {
    if (url && !/^https?:/i.test(url)) {
      estado = { estado: 'no-analizable' };
    } else {
      const [inyeccion] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: extraerPagina });
      const resultado = analizarPagina(inyeccion.result, await cargarDatos());
      estado = resultado.analizable
        ? { estado: 'listo', resultado, documento: inyeccion.documentId }
        : { estado: 'no-analizable' };
    }
  } catch (error) {
    estado = { estado: motivoDelFallo(error, url) };
    if (estado.estado === 'error') console.error('Centinel:', error);
  }
  if (vigente()) await guardar(idPestana, { tipo: 'pagina', ...estado });
}

/** El enlace se analiza por su dirección y su texto: nunca se abre. */
async function analizarVinculo(idPestana, href, idMarco = 0) {
  const vigente = nuevoTurno(idPestana);
  await guardar(idPestana, { estado: 'analizando', tipo: 'enlace' });
  let estado;
  try {
    const [inyeccion] = await chrome.scripting.executeScript({
      target: { tabId: idPestana, frameIds: [idMarco] }, func: textoDelEnlace, args: [href],
    }).catch(() => []);
    const resultado = analizarEnlace(href, await cargarDatos(), { texto: inyeccion?.result ?? '' });
    estado = resultado.analizable
      ? { estado: 'listo', resultado, documento: idMarco === 0 ? inyeccion?.documentId : undefined }
      : { estado: 'no-analizable' };
  } catch (error) {
    estado = { estado: 'error' };
    console.error('Centinel:', error);
  }
  if (vigente()) await guardar(idPestana, { tipo: 'enlace', ...estado });
}

/** Un resultado solo vale mientras la pestaña siga en el mismo documento. */
async function comprobarVigencia(idPestana) {
  const clave = claveDe(idPestana);
  const estado = (await chrome.storage.session.get(clave))[clave];
  if (!estado || estado.estado === 'analizando') return;
  if (estado.documento) {
    const [actual] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: () => true })
      .catch(() => []);
    // Los marcos que cargan dentro de la página también avisan "cargando": ahí el documento no cambia.
    if (actual?.documentId === estado.documento) return;
  }
  await olvidar(idPestana);
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: MENU_ENLACE, title: 'Analizar enlace con Centinel', contexts: ['link'] });
});

// sidePanel.open solo se permite dentro del gesto de la persona: va antes de cualquier espera.
const abrirPanel = (idPestana) => chrome.sidePanel.open({ tabId: idPestana })
  .catch((error) => console.warn('Centinel: no se pudo abrir el panel.', error.message));

chrome.action.onClicked.addListener((pestana) => {
  abrirPanel(pestana.id);
  analizarPestana(pestana.id, pestana.url);
});

chrome.contextMenus.onClicked.addListener((info, pestana) => {
  if (info.menuItemId !== MENU_ENLACE || !pestana) return;
  abrirPanel(pestana.id);
  analizarVinculo(pestana.id, info.linkUrl, info.frameId);
});

chrome.runtime.onMessage.addListener((mensaje, remitente) => {
  // Solo se atienden las páginas de la propia extensión.
  if (remitente.id !== chrome.runtime.id || !remitente.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (mensaje?.tipo === 'analizar' && Number.isInteger(mensaje.idPestana)) analizarPestana(mensaje.idPestana);
});

chrome.tabs.onUpdated.addListener((idPestana, cambio) => {
  if (cambio.status) comprobarVigencia(idPestana);
});
chrome.tabs.onRemoved.addListener((idPestana) => olvidar(idPestana));
