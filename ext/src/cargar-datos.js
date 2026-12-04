// Carga una sola vez las listas que viajan dentro de la extensión.
import { crearListaSufijos } from './dominio.js';

const LISTAS = {
  marcas: 'marcas.json',
  tldRiesgo: 'tld-riesgo.json',
  acortadores: 'acortadores.json',
  palabrasGancho: 'palabras-gancho.json',
  alojamientos: 'alojamientos.json',
  urgencia: 'urgencia.json',
  proveedoresIdentidad: 'proveedores-identidad.json',
  marcosConocidos: 'marcos-conocidos.json',
  excepcionesLista: 'excepciones-lista.json',
  grabacion: 'grabacion.json',
};

async function leer(nombre) {
  const respuesta = await fetch(new URL(`../datos/${nombre}`, import.meta.url));
  if (!respuesta.ok) throw new Error(`No se pudo leer ${nombre}`);
  return respuesta;
}

async function cargar() {
  const sufijos = (await leer('public_suffix_list.dat')).text();
  const listas = Object.entries(LISTAS).map(async ([clave, nombre]) => [clave, await (await leer(nombre)).json()]);
  return { listaSufijos: crearListaSufijos(await sufijos), ...Object.fromEntries(await Promise.all(listas)) };
}

let pendiente = null;

export function cargarDatos() {
  pendiente ??= cargar().catch((error) => {
    pendiente = null;
    throw error;
  });
  return pendiente;
}
