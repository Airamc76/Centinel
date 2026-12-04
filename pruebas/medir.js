// Mide los detectores de URL con listas descargadas a mano. Solo lee texto: no visita ninguna dirección.
//
//   datos/feeds-descargados/phishing.txt   una URL por línea
//   datos/feeds-descargados/legitimas.csv  formato Tranco (posición,dominio)
//
//   datos/feeds-descargados/lista-dominios.txt   lista de Phishing.Database (con --lista)
//
// Uso: node pruebas/medir.js [semilla] [tamaño] [--ejemplos] [--lista] [--phishing=archivo]
// Con --lista no sirve medir contra phishing.txt: sale de la misma fuente.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { analizarEnlace } from '../ext/src/analizar.js';
import { crearIndice, enIndice } from '../ext/src/lista-amenazas.js';
import { datos } from './unitarias/datos.js';

const [semilla = 1, tamano = 5000] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number);
const verEjemplos = process.argv.includes('--ejemplos');
const archivoPhishing = process.argv.find((a) => a.startsWith('--phishing='))?.slice(11) ?? 'phishing.txt';
const leer = (nombre) => readFileSync(new URL(`../datos/feeds-descargados/${nombre}`, import.meta.url), 'utf8')
  .split('\n').map((l) => l.trim()).filter(Boolean);

/** Acepta una URL por línea o el CSV de PhishTank, donde la URL es la segunda columna. */
function urlsDe(nombre) {
  const filas = leer(nombre);
  if (!nombre.endsWith('.csv')) return filas;
  return filas.slice(1).map((l) => (l.split(',')[1].startsWith('"') ? l.split('"')[1] : l.split(',')[1]));
}

let lista = null;
if (process.argv.includes('--lista')) {
  const indice = crearIndice(leer('lista-dominios.txt').join('\n'));
  lista = { fecha: '', contiene: (nombre) => enIndice(indice, nombre) };
}

/** Muestra reproducible, con una sola URL por host para que una campaña no domine el resultado. */
function muestra(urls) {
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

const conjuntos = {
  phishing: muestra(urlsDe(archivoPhishing)),
  legitimas: muestra(leer('legitimas.csv').map((l) => `https://${l.split(',')[1]}/`)),
};

const porDetector = new Map();
const resultados = {};
for (const [tipo, urls] of Object.entries(conjuntos)) {
  resultados[tipo] = urls.map((url) => ({ url, ...analizarEnlace(url, datos, { lista }) })).filter((r) => r.analizable);
  for (const r of resultados[tipo]) {
    for (const id of new Set(r.senales.map((s) => s.id))) {
      const fila = porDetector.get(id) ?? { phishing: [], legitimas: [] };
      fila[tipo].push(r.url);
      porDetector.set(id, fila);
    }
  }
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1).replace('.', ',')} %` : '—');
const lineas = [
  `${archivoPhishing}${lista ? ' con lista' : ''} · semilla ${semilla} · ${resultados.phishing.length} URL de phishing · ${resultados.legitimas.length} legítimas`,
  '',
  '| Se considera alerta | VP | FN | FP | VN | Precisión | Exhaustividad | Falsos positivos |',
  '|---|---|---|---|---|---|---|---|',
];
for (const [nombre, minimo] of [['Bajo o más (10)', 10], ['Medio o más (30)', 30]]) {
  const vp = resultados.phishing.filter((r) => r.puntaje >= minimo).length;
  const fp = resultados.legitimas.filter((r) => r.puntaje >= minimo).length;
  const fn = resultados.phishing.length - vp;
  const vn = resultados.legitimas.length - fp;
  lineas.push(`| ${nombre} | ${vp} | ${fn} | ${fp} | ${vn} | ${pct(vp, vp + fp)} | ${pct(vp, vp + fn)} | ${pct(fp, fp + vn)} |`);
}
lineas.push('', '| Detector | En phishing | En legítimas | Precisión |', '|---|---|---|---|');
for (const [id, f] of [...porDetector].sort((a, b) => b[1].phishing.length - a[1].phishing.length)) {
  lineas.push(`| ${id} | ${f.phishing.length} | ${f.legitimas.length} | ${pct(f.phishing.length, f.phishing.length + f.legitimas.length)} |`);
}
const informe = lineas.join('\n');

mkdirSync(new URL('./resultados/', import.meta.url), { recursive: true });
writeFileSync(new URL(`./resultados/medicion-${semilla}-${archivoPhishing.split('.')[0]}${lista ? '-lista' : ''}.md`, import.meta.url), `${informe}\n`);
console.log(informe);

if (verEjemplos) {
  for (const [id, f] of porDetector) {
    if (f.legitimas.length) console.log(`\n[${id}] legítimas marcadas:`, f.legitimas.slice(0, 40).map((u) => new URL(u).hostname).join(' '));
  }
}
