// Listas públicas de dominios peligrosos: opcionales y apagadas por defecto. Se descargan enteras y se
// comparan en el equipo, así que lo que la persona visita no sale del navegador. Ninguna pide clave.

const GITHUB = 'https://raw.githubusercontent.com';
const HAGEZI = `${GITHUB}/hagezi/dns-blocklists/main/wildcard`;

/**
 * `horas` = cada cuánto se renueva. `minimo` = una respuesta con menos entradas no es la lista esperada.
 * La de phishing conserva su clave anterior para no descargarla otra vez al actualizar la extensión.
 */
export const FUENTES = Object.freeze([
  {
    id: 'phishing', clave: 'dominios', nombre: 'Phishing.Database', horas: 24, minimo: 10000,
    url: `${GITHUB}/Phishing-Database/Phishing.Database/master/phishing-domains-ACTIVE.txt`,
  },
  {
    id: 'amenazas', nombre: 'HaGeZi Threat Intelligence', horas: 12, minimo: 20000,
    url: `${HAGEZI}/tif.mini-onlydomains.txt`,
  },
  {
    id: 'malware', nombre: 'URLhaus, vía malware-filter', horas: 12, minimo: 500,
    url: 'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-domains.txt',
  },
  {
    id: 'estafas', nombre: 'HaGeZi Fake', horas: 12, minimo: 1000,
    url: `${HAGEZI}/fake-onlydomains.txt`,
  },
  {
    id: 'publicidad', nombre: 'HaGeZi Pop-Up Ads', horas: 24, minimo: 5000,
    url: `${HAGEZI}/popupads-onlydomains.txt`,
  },
  {
    id: 'mineros', nombre: 'NoCoin', horas: 168, minimo: 50,
    url: `${GITHUB}/hoshsadiq/adblock-nocoin-list/master/hosts.txt`,
  },
]);

export const CLAVE_LISTA = 'lista';
const HORA = 60 * 60 * 1000;
const REINTENTO = HORA;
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
    // Algunas listas usan el formato del archivo hosts: "0.0.0.0 dominio".
    const nombre = linea.trim().toLowerCase().replace(/^(0\.0\.0\.0|127\.0\.0\.1)\s+/, '');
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

const claveDeFuente = (f) => f.clave ?? f.id;

/** { activa, fuentes: { id: { fecha, cantidad } } } */
export async function estadoDeLista() {
  const guardado = (await chrome.storage.local.get(CLAVE_LISTA))[CLAVE_LISTA];
  if (!guardado?.activa) return { activa: false, fuentes: {} };
  // Hasta la versión 0.1.5 había una sola lista.
  return {
    activa: true,
    fuentes: guardado.fuentes ?? { phishing: { fecha: guardado.fecha, cantidad: guardado.cantidad } },
  };
}

async function descargar(fuente) {
  const respuesta = await fetch(fuente.url, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-cache' });
  if (!respuesta.ok) throw new Error(`${fuente.nombre} respondió ${respuesta.status}`);
  const texto = await respuesta.text();
  if (texto.length > MAXIMO_BYTES) throw new Error(`${fuente.nombre}: la lista es demasiado grande`);
  const indice = crearIndice(texto);
  if (indice.length < fuente.minimo) throw new Error(`${fuente.nombre}: la lista está incompleta`);
  return indice;
}

// Los cambios de estado van en fila: dos descargas que terminan a la vez no pueden pisarse.
let fila = Promise.resolve();
const enFila = (tarea) => {
  const resultado = fila.then(tarea);
  fila = resultado.catch(() => {});
  return resultado;
};

const ultimoFallo = new Map();

/** Descarga las fuentes indicadas y guarda las que respondan. Devuelve las que fallaron. */
async function traer(fuentes) {
  const fallidas = [];
  await Promise.all(fuentes.map(async (fuente) => {
    try {
      const indice = await descargar(fuente);
      await enFila(async () => {
        // La persona pudo apagar la función mientras se descargaba.
        const estado = await estadoDeLista();
        if (!estado.activa) return;
        await enAlmacen('readwrite', (a) => a.put(indice, claveDeFuente(fuente)));
        estado.fuentes[fuente.id] = { fecha: new Date().toISOString(), cantidad: indice.length };
        await chrome.storage.local.set({ [CLAVE_LISTA]: estado });
      });
      ultimoFallo.delete(fuente.id);
    } catch (error) {
      ultimoFallo.set(fuente.id, Date.now());
      fallidas.push(fuente.nombre);
      console.warn('Centinel: no se pudo descargar una lista.', error.message);
    }
  }));
  return fallidas;
}

/** La persona activa la función o pide actualizar: se descargan todas. Falla solo si no llegó ninguna. */
export async function activarLista() {
  const estado = await estadoDeLista();
  await chrome.storage.local.set({ [CLAVE_LISTA]: { activa: true, fuentes: estado.fuentes } });
  const fallidas = await traer(FUENTES);
  if (fallidas.length === FUENTES.length) throw new Error('No se pudo descargar ninguna lista');
  return { ...await estadoDeLista(), fallidas };
}

export async function desactivarLista() {
  await enFila(async () => {
    await chrome.storage.local.set({ [CLAVE_LISTA]: { activa: false } });
    await enAlmacen('readwrite', (a) => a.clear());
  });
}

let renovando = null;

/** Se renuevan solo cuando se usan y ya vencieron: sin tareas programadas. */
function renovarSiHaceFalta(estado) {
  if (renovando) return;
  const vencidas = FUENTES.filter((f) => {
    const fecha = estado.fuentes[f.id]?.fecha;
    return (!fecha || Date.now() - Date.parse(fecha) >= f.horas * HORA)
      && Date.now() - (ultimoFallo.get(f.id) ?? 0) >= REINTENTO;
  });
  if (vencidas.length === 0) return;
  renovando = traer(vencidas)
    .catch((error) => console.warn('Centinel: no se pudieron renovar las listas.', error.message))
    .finally(() => { renovando = null; });
}

const enMemoria = new Map();

/** Listas listas para consultar, o null si están apagadas. No espera a ninguna descarga. */
export async function obtenerLista() {
  const estado = await estadoDeLista();
  if (!estado.activa) {
    enMemoria.clear();
    return null;
  }
  const fuentes = {};
  for (const fuente of FUENTES) {
    const fecha = estado.fuentes[fuente.id]?.fecha;
    if (!fecha) continue;
    if (enMemoria.get(fuente.id)?.fecha !== fecha) {
      const indice = await enAlmacen('readonly', (a) => a.get(claveDeFuente(fuente)));
      if (!indice) continue;
      enMemoria.set(fuente.id, { fecha, contiene: (nombre) => enIndice(indice, nombre) });
    }
    fuentes[fuente.id] = enMemoria.get(fuente.id);
  }
  renovarSiHaceFalta(estado);
  return { fuentes };
}
