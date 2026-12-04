// Conecta el panel con la extensión: sigue la pestaña activa de su ventana y muestra su resultado.
import { activarAutomatico, automaticoActivo, desactivarAutomatico } from './automatico.js';
import { claveDe } from './estado.js';
import { CLAVE_CONSULTAS, consultasActivas, guardarConsultas } from './consultas.js';
import { activarLista, CLAVE_LISTA, desactivarLista, estadoDeLista } from './lista-amenazas.js';
import { pintar } from './vista.js';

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

async function idActual() {
  if (fija) return fija;
  const [activa] = await chrome.tabs.query({ active: true, windowId: idVentana });
  return activa?.id;
}

async function actualizar() {
  const turno = ++vuelta;
  const idPestana = await idActual();
  const clave = claveDe(idPestana);
  const estado = (await chrome.storage.session.get(clave))[clave];
  const huella = JSON.stringify([idPestana, estado ?? null]);
  // Redibujar sin cambios cerraría las señales que la persona abrió.
  if (turno !== vuelta || huella === dibujado) return;
  dibujado = huella;
  anuncio.textContent = pintar(vista, estado, {
    analizar: () => chrome.runtime.sendMessage({ tipo: 'analizar', idPestana }),
  });
}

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

chrome.storage.session.onChanged.addListener(() => actualizar());
chrome.tabs.onActivated.addListener(({ windowId }) => {
  if (windowId === idVentana) actualizar();
});
await actualizar();
