// Proceso de fondo: analiza a pedido (ícono y menú del clic derecho) y, si la persona lo activa, cada
// página que mira. Guarda el resultado y lo muestra en el ícono.
import { analizarEnlace, analizarPagina } from './analizar.js';
import { automaticoActivo, CLAVE_AUTOMATICO, CLAVE_CORREO, correoAutomaticoActivo, esBandeja, ORIGENES, ORIGENES_CORREO } from './automatico.js';
import { cargarDatos } from './cargar-datos.js';
import { dominiosDeConfianza } from './confianza.js';
import { analizarCorreo, analizarCorreoAbierto } from './correo/analizar.js';
import { consultar, consultasActivas } from './consultas.js';
import { claveDe, ICONO_NORMAL, ICONOS_ALERTA, INSIGNIAS } from './estado.js';
import { extraerCorreoAbierto } from './extraer-correo.js';
import { motivoDelFallo, seFue } from './fallos.js';
import { extraerPagina, textoDelEnlace } from './extraer-pagina.js';
import { obtenerLista } from './lista-amenazas.js';

const MENU_ENLACE = 'analizar-enlace';
// Margen para que las páginas que se arman al cargar terminen, y para no analizar redirecciones.
const ESPERA_AUTOMATICO = 800;
// El mensaje puede tardar en dibujarse después de que cambia la dirección.
const INTENTOS_BANDEJA = 3;
const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));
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
async function consultasPara(direccion, datos, confianza) {
  if (!await consultasActivas()) return null;
  return consultar(direccion, datos, confianza).catch((error) => {
    console.warn('Centinel: no se pudo consultar en línea.', error.message);
    return null;
  });
}

/** El mensaje abierto en la bandeja se lee desde la pantalla: no se descarga ni se envía. */
async function analizarBandeja(idPestana, intentos, vigente) {
  let inyeccion;
  for (let i = 1; ; i++) {
    [inyeccion] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: extraerCorreoAbierto });
    if (inyeccion.result?.mensaje || inyeccion.result?.original || i >= intentos || !vigente()) break;
    await pausa(ESPERA_AUTOMATICO);
  }
  const leido = inyeccion.result;
  const datos = await cargarDatos();
  const lista = await listaDisponible();
  const resultado = leido?.original
    ? await analizarCorreo(new TextEncoder().encode(leido.original), datos, { lista, origen: 'original' })
    : analizarCorreoAbierto(leido?.mensaje, datos, { lista });
  return {
    tipo: 'correo', documento: inyeccion.documentId, direccion: leido?.url,
    ...(resultado.analizable ? { estado: 'listo', resultado } : { estado: 'sin-correo' }),
  };
}

async function analizarPaginaAbierta(idPestana) {
  const [inyeccion] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: extraerPagina });
  if (esBandeja(inyeccion.result?.url)) return null;
  const datos = await cargarDatos();
  const dominiosConfianza = await dominiosDeConfianza();
  const resultado = analizarPagina(inyeccion.result, datos, {
    dominiosConfianza, lista: await listaDisponible(),
    consultas: await consultasPara(inyeccion.result?.url, datos, dominiosConfianza),
  });
  return resultado.analizable
    ? { estado: 'listo', resultado, documento: inyeccion.documentId, direccion: inyeccion.result.url }
    : { estado: 'no-analizable' };
}

async function analizarPestana(idPestana, url, automatico = false) {
  const vigente = nuevoTurno(idPestana);
  const enBandeja = esBandeja(url);
  // En la bandeja, la revisión automática no anuncia nada hasta saber que hay un mensaje abierto.
  if (!(automatico && enBandeja)) {
    await guardar(idPestana, { estado: 'analizando', tipo: enBandeja ? 'correo' : 'pagina', direccion: url, automatico });
  }
  let estado;
  try {
    if (url && !/^https?:/i.test(url)) {
      estado = { estado: 'no-analizable' };
    } else {
      const intentos = automatico ? INTENTOS_BANDEJA : 1;
      estado = (enBandeja ? null : await analizarPaginaAbierta(idPestana))
        ?? await analizarBandeja(idPestana, intentos, vigente);
    }
  } catch (error) {
    if (seFue(error)) {
      if (vigente()) await olvidar(idPestana);
      return;
    }
    estado = { estado: motivoDelFallo(error, url) };
    if (estado.estado === 'error') console.error('Centinel:', error);
  }
  if (!vigente()) return;
  // Mirar la lista de mensajes sin abrir ninguno no es un resultado.
  if (automatico && estado.estado === 'sin-correo') await olvidar(idPestana);
  else await guardar(idPestana, { tipo: 'pagina', direccion: url, ...estado });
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
    const dominiosConfianza = await dominiosDeConfianza();
    const resultado = analizarEnlace(href, datos, {
      texto: inyeccion?.result ?? '', dominiosConfianza, lista: await listaDisponible(),
      consultas: await consultasPara(href, datos, dominiosConfianza),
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
    const [actual] = await chrome.scripting.executeScript({ target: { tabId: idPestana }, func: () => location.href })
      .catch(() => []);
    // Los marcos que cargan dentro de la página también avisan "cargando": ahí el documento no cambia.
    // En la bandeja, en cambio, se pasa de un mensaje a otro sin cambiar de documento.
    if (actual?.documentId === estado.documento && (estado.tipo !== 'correo' || actual.result === estado.direccion)) return;
  }
  await olvidar(idPestana);
}

/**
 * Análisis automático, pensado para gastar poco: solo la pestaña que se está mirando, una vez que
 * terminó de cargar, y sin repetir si ya hay un resultado para esa dirección. No deja nada
 * ejecutándose dentro de la página.
 */
async function revisarPestana(idPestana) {
  const todas = await automaticoActivo();
  if (!todas && !await correoAutomaticoActivo()) return;
  const pestana = await chrome.tabs.get(idPestana).catch(() => null);
  if (!pestana?.active || pestana.status !== 'complete' || !/^https?:/i.test(pestana.url ?? '')) return;
  if (!todas && !esBandeja(pestana.url)) return;
  const estado = await leerEstado(idPestana);
  if (estado && (estado.tipo === 'enlace' || estado.direccion === pestana.url)) return;
  await analizarPestana(idPestana, pestana.url, true);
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
  if (!Number.isInteger(mensaje?.idPestana)) return;
  if (mensaje.tipo === 'analizar') analizarPestana(mensaje.idPestana);
  if (mensaje.tipo === 'analizar-enlace' && typeof mensaje.href === 'string') analizarVinculo(mensaje.idPestana, mensaje.href);
});

chrome.tabs.onUpdated.addListener((idPestana, cambio) => {
  // En la bandeja, abrir otro mensaje solo cambia la dirección.
  const otroMensaje = esBandeja(cambio.url);
  if (cambio.status || otroMensaje) comprobarVigencia(idPestana);
  if (cambio.status === 'complete' || otroMensaje) programarRevision(idPestana);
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
  if ([CLAVE_AUTOMATICO, CLAVE_CORREO].some((clave) => cambios[clave]?.newValue === true)) revisarPestanasVisibles();
});
// Si la persona quita el permiso desde Chrome, la función queda apagada.
chrome.permissions.onRemoved.addListener(async () => {
  for (const [origenes, clave] of [[ORIGENES, CLAVE_AUTOMATICO], [ORIGENES_CORREO, CLAVE_CORREO]]) {
    if (!await chrome.permissions.contains({ origins: [...origenes] })) await chrome.storage.local.set({ [clave]: false });
  }
});
