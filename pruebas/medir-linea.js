// Mide cuánto suman la lista y el DNS de seguridad. Pregunta nombres a Cloudflare: no visita ningún
// sitio. RDAP no se mide aquí porque limita las consultas seguidas.
//
//   datos/feeds-descargados/  phishtank.csv, openphish.txt, legitimas.csv, lista-dominios.txt
//
// Uso: node pruebas/medir-linea.js [semilla]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { analizarEnlace } from '../ext/src/analizar.js';
import { consultar, DNS_SEGURO } from '../ext/src/consultas.js';
import { crearIndice, enIndice } from '../ext/src/lista-amenazas.js';
import { datos } from './unitarias/datos.js';

const semilla = Number(process.argv[2] ?? 1);
const leer = (nombre) => readFileSync(new URL(`../datos/feeds-descargados/${nombre}`, import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim()).filter(Boolean);

const memoria = {};
globalThis.chrome = { storage: { session: { get: async (k) => ({ [k]: memoria[k] }), set: async (v) => Object.assign(memoria, v) } } };
const real = globalThis.fetch;
globalThis.fetch = (url, opciones) => (url.startsWith(DNS_SEGURO) ? real(url, opciones) : Promise.resolve(new Response('', { status: 404 })));

const indice = crearIndice(leer('lista-dominios.txt').join('\n'));
const lista = { fecha: '', contiene: (nombre) => enIndice(indice, nombre) };

/** Muestra reproducible con una sola URL por host. */
function muestra(urls, tamano) {
  let estado = (semilla * 2654435761) % 2147483647 || 1;
  const azar = (n) => (estado = (estado * 48271) % 2147483647) % n;
  const copia = [...urls];
  const hosts = new Set();
  const elegidas = [];
  for (let i = 0; i < copia.length && elegidas.length < tamano; i++) {
    const j = i + azar(copia.length - i);
    [copia[i], copia[j]] = [copia[j], copia[i]];
    const host = URL.parse(copia[i])?.hostname;
    if (!host || hosts.has(host)) continue;
    hosts.add(host);
    elegidas.push(copia[i]);
  }
  return elegidas;
}

const phishtank = leer('phishtank.csv').slice(1).map((l) => (l.split(',')[1].startsWith('"') ? l.split('"')[1] : l.split(',')[1]));
const conjuntos = [
  ['OpenPhish (phishing reciente)', muestra(leer('openphish.txt'), 300)],
  ['PhishTank', muestra(phishtank, 600)],
  ['Tranco (legítimos)', muestra(leer('legitimas.csv').map((l) => `https://${l.split(',')[1]}/`), 1000)],
];

const lineas = [`Semilla ${semilla} · alerta = "Bajo" o más`, '', '| Muestra | n | Reglas | Reglas + lista | Reglas + lista + DNS | Consultas sin respuesta |', '|---|---|---|---|---|---|'];
for (const [nombre, urls] of conjuntos) {
  const resultados = [];
  for (let i = 0; i < urls.length; i += 8) {
    resultados.push(...await Promise.all(urls.slice(i, i + 8).map(async (url) => {
      const consultas = await consultar(url, datos);
      const alerta = (opciones) => analizarEnlace(url, datos, opciones).puntaje >= 10;
      return { reglas: alerta(), conLista: alerta({ lista }), todo: alerta({ lista, consultas }), fallo: consultas?.fallidas.includes('el DNS de seguridad') };
    })));
  }
  const n = resultados.length;
  const celda = (campo) => {
    const v = resultados.filter((r) => r[campo]).length;
    return `${v} (${((100 * v) / n).toFixed(1).replace('.', ',')} %)`;
  };
  lineas.push(`| ${nombre} | ${n} | ${celda('reglas')} | ${celda('conLista')} | ${celda('todo')} | ${resultados.filter((r) => r.fallo).length} |`);
}
const informe = lineas.join('\n');
mkdirSync(new URL('./resultados/', import.meta.url), { recursive: true });
writeFileSync(new URL(`./resultados/medicion-en-linea-${semilla}.md`, import.meta.url), `${informe}\n`);
console.log(informe);
