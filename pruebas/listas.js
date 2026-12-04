// Descarga las mismas listas que usa la extensión, para medir con ellas.
// Uso: npm run listas
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crearIndice, enIndice, FUENTES } from '../ext/src/lista-amenazas.js';

const CARPETA = new URL('../datos/feeds-descargados/listas/', import.meta.url);

/** Las listas ya descargadas, con la misma forma que usa la extensión. */
export function listasDescargadas() {
  return {
    fuentes: Object.fromEntries(FUENTES.map((f) => {
      const indice = crearIndice(readFileSync(new URL(`${f.id}.txt`, CARPETA), 'utf8'));
      return [f.id, { fecha: new Date().toISOString(), contiene: (nombre) => enIndice(indice, nombre) }];
    })),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  mkdirSync(CARPETA, { recursive: true });
  for (const f of FUENTES) {
    const respuesta = await fetch(f.url, { headers: { 'user-agent': 'Centinel-research' } });
    if (!respuesta.ok) throw new Error(`${f.nombre} respondió ${respuesta.status}`);
    const texto = await respuesta.text();
    writeFileSync(new URL(`${f.id}.txt`, CARPETA), texto);
    console.log(`${f.nombre}: ${crearIndice(texto).length} dominios, ${(texto.length / 1e6).toFixed(1)} MB`);
  }
}
