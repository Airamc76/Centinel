// Carga para Node las mismas listas que usa la extensión.
import { readFileSync } from 'node:fs';
import { crearListaSufijos } from '../../ext/src/dominio.js';

const leer = (nombre) => readFileSync(new URL(`../../ext/datos/${nombre}`, import.meta.url), 'utf8');

export const datos = {
  listaSufijos: crearListaSufijos(leer('public_suffix_list.dat')),
  marcas: JSON.parse(leer('marcas.json')),
  tldRiesgo: JSON.parse(leer('tld-riesgo.json')),
  acortadores: JSON.parse(leer('acortadores.json')),
  palabrasGancho: JSON.parse(leer('palabras-gancho.json')),
  alojamientos: JSON.parse(leer('alojamientos.json')),
  urgencia: JSON.parse(leer('urgencia.json')),
  proveedoresIdentidad: JSON.parse(leer('proveedores-identidad.json')),
  marcosConocidos: JSON.parse(leer('marcos-conocidos.json')),
  excepcionesLista: JSON.parse(leer('excepciones-lista.json')),
  grabacion: JSON.parse(leer('grabacion.json')),
};
