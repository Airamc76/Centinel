// Conecta el panel con la extensión: sigue la pestaña activa de su ventana y muestra su resultado.
import {
  activarAutomatico, activarCorreoAutomatico, automaticoActivo, correoAutomaticoActivo, desactivarAutomatico, desactivarCorreoAutomatico,
} from './automatico.js';
import { cargarDatos } from './cargar-datos.js';
import { CLAVE_CONFIANZA, confiarEn, dejarDeConfiar, dominiosDeConfianza } from './confianza.js';
import { analizarCorreo } from './correo/analizar.js';
import { LIMITE_BYTES } from './correo/eml.js';
import { crearInforme } from './informe.js';
import { claveDe } from './estado.js';
import { CLAVE_CONSULTAS, consultasActivas, guardarConsultas } from './consultas.js';
import { activarLista, CLAVE_LISTA, desactivarLista, estadoDeLista, obtenerLista } from './lista-amenazas.js';
import { icono, pintar } from './vista.js';

const vista = document.getElementById('vista');
const anuncio = document.getElementById('anuncio');
const interruptor = document.getElementById('automatico');
const avisoAutomatico = document.getElementById('automatico-estado');
const interruptorLista = document.getElementById('lista');
const avisoLista = document.getElementById('lista-estado');
const botonLista = document.getElementById('lista-actualizar');
let descargando = false;
const interruptorConsultas = document.getElementById('consultas');
const avisoConsultas = document.getElementById('consultas-estado');
// Permite fijar la pestaña cuando el panel se abre como página, para las pruebas.
const fija = Number(new URLSearchParams(location.search).get('pestana')) || null;
const { id: idVentana } = await chrome.windows.getCurrent();

let dibujado;
let vuelta = 0;
// Mientras se muestra un correo, el panel deja de seguir a la pestaña.
let correo = null;
let turnoCorreo = 0;

async function idActual() {
  if (fija) return fija;
  const [activa] = await chrome.tabs.query({ active: true, windowId: idVentana });
  return activa?.id;
}

const estadoDePestana = async (idPestana) => (await chrome.storage.session.get(claveDe(idPestana)))[claveDe(idPestana)];

/** Vuelve a analizar lo que se está mostrando: el enlace o la página. */
async function reanalizar(estado) {
  const idPestana = await idActual();
  await chrome.runtime.sendMessage(estado?.tipo === 'enlace'
    ? { tipo: 'analizar-enlace', idPestana, href: estado.resultado.url }
    : { tipo: 'analizar', idPestana });
}

function guardarArchivo(nombre, contenido, tipo) {
  const url = URL.createObjectURL(new Blob([contenido], { type: `${tipo};charset=utf-8` }));
  const enlace = Object.assign(document.createElement('a'), { href: url, download: nombre });
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function informe(formato, { resultado, tipo }) {
  const { nombre, markdown, json } = crearInforme(resultado, { tipo, version: chrome.runtime.getManifest().version });
  try {
    if (formato === 'copiar') {
      await navigator.clipboard.writeText(markdown);
      return 'Informe copiado. Pégalo en tu ticket o documento.';
    }
    const extension = formato === 'json' ? 'json' : 'md';
    guardarArchivo(`${nombre}.${extension}`, formato === 'json' ? json : markdown, formato === 'json' ? 'application/json' : 'text/markdown');
    return `Se guardó ${nombre}.${extension} en tus descargas.`;
  } catch {
    return 'No se pudo generar el informe. Vuelve a intentarlo.';
  }
}

const acciones = {
  analizar: async () => chrome.runtime.sendMessage({ tipo: 'analizar', idPestana: await idActual() }),
  confiar: async (nombre, estado) => {
    await confiarEn(nombre);
    await reanalizar(estado);
  },
  dejarDeConfiar: async (nombre, estado) => {
    await dejarDeConfiar(nombre);
    await reanalizar(estado);
  },
  informe,
  volver: () => {
    correo = null;
    actualizar();
  },
};

async function actualizar() {
  const turno = ++vuelta;
  const idPestana = await idActual();
  const estado = correo ?? await estadoDePestana(idPestana);
  const huella = JSON.stringify([correo ? 'correo' : idPestana, estado ?? null]);
  // Redibujar sin cambios cerraría las señales que la persona abrió.
  if (turno !== vuelta || huella === dibujado) return;
  dibujado = huella;
  anuncio.textContent = pintar(vista, estado, acciones);
}

/** Analiza en el panel un correo traído por la persona: `leer` devuelve sus bytes. */
async function abrirCorreo(origen, tamano, leer) {
  const turno = ++turnoCorreo;
  const mostrar = async (estado) => {
    if (turno !== turnoCorreo) return;
    correo = { tipo: 'correo', turno, ...estado };
    await actualizar();
    window.scrollTo({ top: 0 });
    vista.querySelector('#veredicto-titulo')?.focus({ preventScroll: true });
  };
  const invalido = { estado: 'correo-invalido', motivo: origen === 'pegado' ? 'pegado' : null };
  if (tamano > LIMITE_BYTES) {
    await mostrar({ estado: 'correo-invalido', motivo: 'grande' });
    return false;
  }
  await mostrar({ estado: 'analizando' });
  try {
    const resultado = await analizarCorreo(await leer(), await cargarDatos(), {
      origen, lista: await obtenerLista().catch(() => null),
    });
    await mostrar(resultado.analizable ? { estado: 'listo', resultado } : invalido);
    return resultado.analizable;
  } catch (error) {
    console.error('Centinel:', error);
    await mostrar(invalido);
    return false;
  }
}

const abrirArchivo = (archivo) => abrirCorreo('archivo', archivo.size, async () => new Uint8Array(await archivo.arrayBuffer()));

const pegado = document.getElementById('correo-texto');
const botonPegado = document.getElementById('correo-pegado');
botonPegado.prepend(icono('shield'));
document.querySelector('.otras-formas summary').append(icono('chevron-down', 'despliegue'));
botonPegado.addEventListener('click', async () => {
  const bytes = new TextEncoder().encode(pegado.value.trimStart());
  if (bytes.length === 0) {
    pegado.focus();
    return;
  }
  // Una vez analizado, el texto no se queda a la vista.
  if (await abrirCorreo('pegado', bytes.length, () => bytes)) pegado.value = '';
});

const interruptorCorreo = document.getElementById('correo-automatico');
const avisoCorreo = document.getElementById('correo-automatico-estado');
async function reflejarCorreo() {
  interruptorCorreo.checked = await correoAutomaticoActivo();
}
interruptorCorreo.addEventListener('change', async () => {
  if (interruptorCorreo.checked) {
    // La petición del permiso tiene que salir directamente de este gesto.
    const concedido = await activarCorreoAutomatico().catch(() => false);
    avisoCorreo.textContent = concedido
      ? 'Activado. Al abrir un mensaje en Gmail, el ícono mostrará su riesgo.'
      : 'No se activó porque falta el permiso de Chrome.';
  } else {
    await desactivarCorreoAutomatico();
    avisoCorreo.textContent = 'Desactivado. Centinel solo lee un correo cuando haces clic.';
  }
  await reflejarCorreo();
});
chrome.storage.local.onChanged.addListener(() => reflejarCorreo());
chrome.permissions.onRemoved.addListener(() => reflejarCorreo());
await reflejarCorreo();

const selector = document.getElementById('correo-archivo');
const botonCorreo = document.getElementById('correo-boton');
botonCorreo.prepend(icono('mail'));
botonCorreo.addEventListener('click', () => selector.click());
selector.addEventListener('change', () => {
  if (selector.files[0]) abrirArchivo(selector.files[0]);
  // Permite volver a elegir el mismo archivo.
  selector.value = '';
});
const traeArchivos = (evento) => evento.dataTransfer?.types.includes('Files');
for (const tipo of ['dragenter', 'dragover']) {
  document.addEventListener(tipo, (evento) => {
    if (!traeArchivos(evento)) return;
    // Sin esto, soltar el archivo haría que el panel lo abriera.
    evento.preventDefault();
    document.body.classList.add('arrastrando');
  });
}
document.addEventListener('dragleave', (evento) => {
  if (!evento.relatedTarget) document.body.classList.remove('arrastrando');
});
document.addEventListener('drop', (evento) => {
  if (!traeArchivos(evento)) return;
  evento.preventDefault();
  document.body.classList.remove('arrastrando');
  if (evento.dataTransfer.files[0]) abrirArchivo(evento.dataTransfer.files[0]);
});

const opcionConfianza = document.getElementById('confianza-opcion');
async function reflejarConfianza() {
  const nombres = await dominiosDeConfianza();
  opcionConfianza.hidden = nombres.length === 0;
  document.getElementById('confianza-lista').replaceChildren(...nombres.map((nombre) => {
    const fila = document.createElement('li');
    const texto = Object.assign(document.createElement('span'), { textContent: nombre });
    const quitar = Object.assign(document.createElement('button'), { type: 'button', className: 'boton secundario', textContent: 'Quitar' });
    quitar.setAttribute('aria-label', `Dejar de confiar en ${nombre}`);
    quitar.addEventListener('click', () => dejarDeConfiar(nombre));
    fila.append(texto, quitar);
    return fila;
  }));
}
chrome.storage.local.onChanged.addListener((cambios) => {
  if (cambios[CLAVE_CONFIANZA]) reflejarConfianza();
});
await reflejarConfianza();

async function reflejarAutomatico() {
  interruptor.checked = await automaticoActivo();
}

interruptor.addEventListener('change', async () => {
  if (interruptor.checked) {
    // La petición del permiso tiene que salir directamente de este gesto.
    const concedido = await activarAutomatico().catch(() => false);
    avisoAutomatico.textContent = concedido
      ? 'Activado. El ícono cambiará si una página tiene riesgo medio o mayor.'
      : 'No se activó porque falta el permiso de Chrome.';
  } else {
    await desactivarAutomatico();
    avisoAutomatico.textContent = 'Desactivado. Centinel solo lee una página cuando haces clic.';
  }
  await reflejarAutomatico();
});
chrome.storage.local.onChanged.addListener(() => reflejarAutomatico());

function describirLista({ fuentes, fallidas = [] }) {
  const disponibles = Object.values(fuentes);
  if (disponibles.length === 0) return 'Activadas. Todavía no se descargó ninguna lista.';
  const cantidad = disponibles.reduce((total, f) => total + f.cantidad, 0);
  // La más antigua dice qué tan al día está el conjunto.
  const fecha = new Date(Math.min(...disponibles.map((f) => Date.parse(f.fecha))));
  return [
    `Activadas: ${cantidad.toLocaleString('es-419')} entradas de ${disponibles.length} ${disponibles.length === 1 ? 'lista' : 'listas'}.`,
    `Actualizadas el ${fecha.toLocaleString('es-419', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}.`,
    fallidas.length ? `No se pudo descargar: ${fallidas.join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

async function reflejarLista() {
  if (descargando) return;
  const estado = await estadoDeLista();
  interruptorLista.checked = estado.activa;
  botonLista.hidden = !estado.activa;
  if (estado.activa) avisoLista.textContent = describirLista(estado);
}

/** Descarga o borra las listas, sin permitir otra orden mientras tanto. */
async function cambiarListas(activar) {
  descargando = true;
  interruptorLista.disabled = true;
  botonLista.disabled = true;
  const yaEstaban = (await estadoDeLista()).activa;
  try {
    if (activar) {
      avisoLista.textContent = 'Descargando las listas…';
      avisoLista.textContent = describirLista(await activarLista());
    } else {
      await desactivarLista();
      avisoLista.textContent = 'Desactivadas. Las listas se borraron de tu equipo.';
    }
  } catch {
    // Si ya había listas descargadas, un fallo al actualizar no las borra.
    if (!yaEstaban) await desactivarLista().catch(() => {});
    avisoLista.textContent = 'No se pudieron descargar las listas. Revisa tu conexión y vuelve a intentarlo.';
  }
  descargando = false;
  interruptorLista.disabled = false;
  botonLista.disabled = false;
  const { activa } = await estadoDeLista();
  interruptorLista.checked = activa;
  botonLista.hidden = !activa;
}

interruptorLista.addEventListener('change', () => cambiarListas(interruptorLista.checked));
botonLista.addEventListener('click', () => cambiarListas(true));
chrome.storage.local.onChanged.addListener((cambios) => {
  if (cambios[CLAVE_LISTA]) reflejarLista();
});
await reflejarLista();

async function reflejarConsultas() {
  interruptorConsultas.checked = await consultasActivas();
}
interruptorConsultas.addEventListener('change', async () => {
  await guardarConsultas(interruptorConsultas.checked);
  avisoConsultas.textContent = interruptorConsultas.checked
    ? 'Activadas. Pulsa "Analizar de nuevo" para consultar esta página.'
    : 'Desactivadas. No se envía ningún nombre.';
});
chrome.storage.local.onChanged.addListener((cambios) => {
  if (cambios[CLAVE_CONSULTAS]) reflejarConsultas();
});
await reflejarConsultas();
chrome.permissions.onRemoved.addListener(() => reflejarAutomatico());
await reflejarAutomatico();

chrome.storage.session.onChanged.addListener(async (cambios) => {
  // Si la persona pide analizar la pestaña, el correo deja el panel. El análisis automático no lo saca.
  if (correo) {
    const nuevo = cambios[claveDe(await idActual())]?.newValue;
    if (nuevo?.estado === 'analizando' && !nuevo.automatico) correo = null;
  }
  actualizar();
});
chrome.tabs.onActivated.addListener(({ windowId }) => {
  if (windowId === idVentana) actualizar();
});
await actualizar();
