// Lista pública de dominios de phishing: opcional y apagada por defecto. Se descarga entera y se
// compara en el equipo, así que lo que la persona visita no sale del navegador. Es el único archivo
// de la extensión que pide algo a internet.

export const URL_LISTA = 'https://raw.githubusercontent.com/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt';
export const CLAVE_LISTA = 'lista';
const VIGENCIA = 24 * 60 * 60 * 1000;
const REINTENTO = 60 * 60 * 1000;
// Una respuesta con menos entradas o más grande que esto no es la lista esperada.
const MINIMO = 10000;
const MAXIMO_BYTES = 60 * 1024 * 1024;

/** Número de 52 bits por dominio: ocupa mucho menos que el texto y las coincidencias falsas son despreciables. */
export function huella(texto) {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b ^ c, 0x5bd1e995);
    b ^= b >>> 15;
  }
  return (a >>> 0) * 0x100000 + ((b >>> 0) & 0xfffff);
}

/** Convierte el texto descargado en un índice ordenado. Descarta lo que no sea un nombre de dominio. */
export function crearIndice(texto) {
  const huellas = [];
  for (const linea of texto.split('\n')) {
    const nombre = linea.trim().toLowerCase();
    if (nombre.length <= 253 && /^[a-z0-9_-]+(\.[a-z0-9_-]+)+$/.test(nombre)) huellas.push(huella(nombre));
  }
  return Float64Array.from(huellas).sort();
}

export function enIndice(indice, nombre) {
  const buscada = huella(nombre);
  let desde = 0;
  let hasta = indice.length - 1;
  while (desde <= hasta) {
    const medio = (desde + hasta) >> 1;
    if (indice[medio] === buscada) return true;
    if (indice[medio] < buscada) desde = medio + 1;
    else hasta = medio - 1;
  }
  return false;
}

function enAlmacen(modo, accion) {
  return new Promise((listo, fallo) => {
    const apertura = indexedDB.open('centinel', 1);
    apertura.onupgradeneeded = () => apertura.result.createObjectStore('listas');
    apertura.onerror = () => fallo(apertura.error);
    apertura.onsuccess = () => {
      const base = apertura.result;
      const operacion = base.transaction('listas', modo);
      const pedido = accion(operacion.objectStore('listas'));
      operacion.oncomplete = () => {
        base.close();
        listo(pedido.result);
      };
      operacion.onabort = () => {
        base.close();
        fallo(operacion.error);
      };
    };
  });
}

export const estadoDeLista = async () => (await chrome.storage.local.get(CLAVE_LISTA))[CLAVE_LISTA] ?? { activa: false };

async function descargar() {
  const respuesta = await fetch(URL_LISTA, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`La lista respondió ${respuesta.status}`);
  const texto = await respuesta.text();
  if (texto.length > MAXIMO_BYTES) throw new Error('La lista es demasiado grande');
  const indice = crearIndice(texto);
  if (indice.length < MINIMO) throw new Error('La lista está incompleta');
  return indice;
}

async function guardar(indice) {
  await enAlmacen('readwrite', (a) => a.put(indice, 'dominios'));
  await chrome.storage.local.set({
    [CLAVE_LISTA]: { activa: true, fecha: new Date().toISOString(), cantidad: indice.length },
  });
}

/** La persona activa la función: se descarga la lista y queda guardada. */
export async function activarLista() {
  await guardar(await descargar());
  return estadoDeLista();
}

export async function desactivarLista() {
  await chrome.storage.local.set({ [CLAVE_LISTA]: { activa: false } });
  await enAlmacen('readwrite', (a) => a.delete('dominios'));
}

let renovando = null;
let ultimoFallo = 0;

/** Se renueva solo cuando se usa y ya tiene más de un día: sin tareas programadas. */
function renovarSiHaceFalta(estado) {
  if (renovando || Date.now() - Date.parse(estado.fecha) < VIGENCIA || Date.now() - ultimoFallo < REINTENTO) return;
  renovando = descargar()
    // La persona pudo apagar la función mientras se descargaba.
    .then(async (indice) => ((await estadoDeLista()).activa ? guardar(indice) : undefined))
    .catch((error) => {
      ultimoFallo = Date.now();
      console.warn('Centinel: no se pudo renovar la lista.', error.message);
    })
    .finally(() => { renovando = null; });
}

let enMemoria = null;

/** Lista lista para consultar, o null si está apagada. No espera a ninguna descarga. */
export async function obtenerLista() {
  const estado = await estadoDeLista();
  if (!estado.activa) {
    enMemoria = null;
    return null;
  }
  if (enMemoria?.fecha !== estado.fecha) {
    const indice = await enAlmacen('readonly', (a) => a.get('dominios'));
    if (!indice) return null;
    enMemoria = { fecha: estado.fecha, contiene: (nombre) => enIndice(indice, nombre) };
  }
  renovarSiHaceFalta(estado);
  return enMemoria;
}
