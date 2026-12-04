// Conecta el panel con la extensión: sigue la pestaña activa de su ventana y muestra su resultado.
import { claveDe } from './estado.js';
import { pintar } from './vista.js';

const vista = document.getElementById('vista');
const anuncio = document.getElementById('anuncio');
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

chrome.storage.session.onChanged.addListener(() => actualizar());
chrome.tabs.onActivated.addListener(({ windowId }) => {
  if (windowId === idVentana) actualizar();
});
await actualizar();
