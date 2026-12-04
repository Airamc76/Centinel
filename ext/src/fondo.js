// Proceso de fondo: analiza a pedido (ícono y menú del clic derecho) y, si la persona lo activa, cada
// página que mira. Guarda el resultado y lo muestra en el ícono.
import { analizarEnlace, analizarPagina } from './analizar.js';
import { automaticoActivo, CLAVE_AUTOMATICO, ORIGENES } from './automatico.js';
import { cargarDatos } from './cargar-datos.js';
import { consultar, consultasActivas } from './consultas.js';
import { claveDe, ICONO_NORMAL, ICONOS_ALERTA, INSIGNIAS } from './estado.js';
import { motivoDelFallo, seFue } from './fallos.js';
import { extraerPagina, textoDelEnlace } from './extraer-pagina.js';
import { obtenerLista } from './lista-amenazas.js';

const MENU_ENLACE = 'analizar-enlace';
// Margen para que las páginas que se arman al cargar terminen, y para no analizar redirecciones.
const ESPERA_AUTOMATICO = 800;
const turnos = new Map();
const pendientes = new Map();
let ultimoTurno = 0;

function nuevoTurno(idPestana) {
  const turno = ++ultimoTurno;
  turnos.set(idPestana, turno);
  return () => turnos.get(idPestana) === turno;
}

// setIcon avisa de una pestaña ya cerrada por runtime.lastError aunque se use como promesa: hay que leerlo.
const ponerIcono = (detalle) => new Promise((listo) => {
  chrome.action.setIcon(detalle, () => {
    void chrome.runtime.lastError;
    listo();
  });
});

async function pintarIcono(idPestana, estado) {
  // El análisis de un enlace no cambia lo que el ícono dice sobre la página.
  if (estado?.tipo === 'enlace') return;
  const nivel = estado?.resultado?.nivel ?? null;
  const insignia = nivel ? INSIGNIAS[nivel.id] : null;
  const alerta = nivel ? ICONOS_ALERTA[nivel.id] : null;
  await ponerIcono({ tabId: idPestana, path: alerta ?? ICONO_NORMAL });
  await chrome.action.setBadgeText({ tabId: idPestana, text: insignia?.texto ?? '' });
  if (insignia) {
    await chrome.action.setBadgeBackgroundColor({ tabId: idPestana, color: insignia.color });
    await chrome.action.setBadgeTextColor({ tabId: idPestana, color: '#FFFFFF' });
  }
  await chrome.action.setTitle({
    tabId: idPestana,
    title: nivel
      ? `Centinel: ${alerta ? 'advertencia, ' : ''}nivel ${nivel.nombre} (${estado.resultado.puntaje} de 100)`
      : 'Analizar esta pestaña con Centinel',
  });
}

async function leerEstado(idPestana) {
  const clave = claveDe(idPestana);
  return (await chrome.storage.session.get(clave))[clave];
}

async function guardar(idPestana, estado) {
  await chrome.storage.session.set({ [claveDe(idPestana)]: estado });
  // La pestaña puede haberse cerrado mientras se analizaba.
  await pintarIcono(idPestana, estado).catch(() => {});
}

/** Borra lo guardado de una pestaña. Un análisis en curso deja de valer. */
async function descartar(idPestana) {
  turnos.delete(idPestana);
  await chrome.storage.session.remove(claveDe(idPestana));
}

async function olvidar(idPestana) {
  await descartar(idPestana);
  await pintarIcono(idPestana, null).catch(() => {});
}

// Si la lista no se puede leer, el análisis sigue sin ella.
const listaDisponible = () => obtenerLista().catch((error) => {
  console.warn('Centinel: no se pudo leer la lista.', error.message);
  return null;
});

// Solo se pregunta en línea si la persona lo activó.
async function consultasPara(direccion, datos) {
  if (!await consultasActivas()) return null;
  return consultar(direccion, datos).catch((error) => {
    console.warn('Centinel: no se pudo consultar en línea.', error.message);
    return null;
  });
}

async function analizarPestana(idPestana, url) {
  const vigente = nuevoTurno(idPestana);
  await guardar(idPestana, { estado: 'analizando', tipo: 'pagina', direccion: url });
  let estado;
  try {
    if (url && !/^https?:/i.test(url)) {
      estado = { estado: 'no-analizable' };
    } else {
      const [inyeccion] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: extraerPagina });
      const datos = await cargarDatos();
      const resultado = analizarPagina(inyeccion.result, datos, {
        lista: await listaDisponible(), consultas: await consultasPara(inyeccion.result?.url, datos),
      });
      estado = resultado.analizable
        ? { estado: 'listo', resultado, documento: inyeccion.documentId, direccion: inyeccion.result.url }
        : { estado: 'no-analizable' };
    }
  } catch (error) {
    if (seFue(error)) {
      if (vigente()) await olvidar(idPestana);
      return;
    }
    estado = { estado: motivoDelFallo(error, url) };
    if (estado.estado === 'error') console.error('Centinel:', error);
  }
  if (vigente()) await guardar(idPestana, { tipo: 'pagina', direccion: url, ...estado });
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
    const datos = await cargarDatos();
    const resultado = analizarEnlace(href, datos, {
      texto: inyeccion?.result ?? '', lista: await listaDisponible(), consultas: await consultasPara(href, datos),
    });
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
  const estado = await leerEstado(idPestana);
  if (!estado || estado.estado === 'analizando') return;
  if (estado.documento) {
    const [actual] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: () => true })
      .catch(() => []);
    // Los marcos que cargan dentro de la página también avisan "cargando": ahí el documento no cambia.
    if (actual?.documentId === estado.documento) return;
  }
  await olvidar(idPestana);
}

/**
 * Análisis automático, pensado para gastar poco: solo la pestaña que se está mirando, una vez que
 * terminó de cargar, y sin repetir si ya hay un resultado para esa dirección. No deja nada
 * ejecutándose dentro de la página.
 */
async function revisarPestana(idPestana) {
  if (!await automaticoActivo()) return;
  const pestana = await chrome.tabs.get(idPestana).catch(() => null);
  if (!pestana?.active || pestana.status !== 'complete' || !/^https?:/i.test(pestana.url ?? '')) return;
  const estado = await leerEstado(idPestana);
  if (estado && (estado.tipo === 'enlace' || estado.direccion === pestana.url)) return;
  await analizarPestana(idPestana, pestana.url);
}

function programarRevision(idPestana) {
  clearTimeout(pendientes.get(idPestana));
  pendientes.set(idPestana, setTimeout(() => {
    pendientes.delete(idPestana);
    revisarPestana(idPestana);
  }, ESPERA_AUTOMATICO));
}

async function revisarPestanasVisibles() {
  for (const pestana of await chrome.tabs.query({ active: true })) programarRevision(pestana.id);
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
  if (cambio.status === 'complete') programarRevision(idPestana);
});
chrome.tabs.onActivated.addListener(({ tabId }) => programarRevision(tabId));
chrome.tabs.onRemoved.addListener((idPestana) => {
  clearTimeout(pendientes.get(idPestana));
  pendientes.delete(idPestana);
  // La pestaña ya no existe: no hay ícono que restaurar.
  descartar(idPestana);
});

// Al activar la función se revisa lo que ya está a la vista.
chrome.storage.local.onChanged.addListener((cambios) => {
  if (cambios[CLAVE_AUTOMATICO]?.newValue === true) revisarPestanasVisibles();
});
// Si la persona quita el permiso desde Chrome, la función queda apagada.
chrome.permissions.onRemoved.addListener(async () => {
  if (!await chrome.permissions.contains({ origins: [...ORIGENES] })) {
    await chrome.storage.local.set({ [CLAVE_AUTOMATICO]: false });
  }
});
