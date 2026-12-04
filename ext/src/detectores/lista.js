// Compara el dominio con una lista pública de phishing ya descargada. No consulta nada en internet.
//
// `lista` = { contiene(dominio): boolean, fecha: string } o nada, si la función está apagada.

import { senal } from './senal.js';
import { descomponerURL } from '../dominio.js';

function fechaEnTexto(valor) {
  const fecha = new Date(valor || NaN);
  return Number.isNaN(fecha.getTime()) ? 'fecha desconocida'
    : fecha.toLocaleDateString('es-419', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Nombres que se pueden buscar en la lista, del más específico al más general. Quedan fuera las marcas
 * conocidas y las plataformas compartidas: las listas las incluyen por una página puntual y marcar el
 * dominio entero sería un falso positivo.
 */
export function candidatosDeLista(u, datos, dominiosConfianza = []) {
  if (!u) return [];
  const registrado = u.dominioRegistrado;
  if (registrado && (dominiosConfianza.includes(registrado) || datos.marcas.some((m) => m.dominios.includes(registrado)))) {
    return [];
  }
  const compartidos = new Set([...datos.excepcionesLista, ...datos.acortadores, ...datos.alojamientos]);
  return [...new Set([u.host, u.host.replace(/^www\./, ''), registrado])]
    .filter((nombre) => nombre && !compartidos.has(nombre));
}

export function detectarEnLista(texto, datos, lista, dominiosConfianza) {
  if (!lista) return [];
  const u = descomponerURL(texto, datos.listaSufijos);
  const hallado = candidatosDeLista(u, datos, dominiosConfianza).find((nombre) => lista.contiene(nombre));
  if (!hallado) return [];
  return [senal('en-lista-de-phishing', {
    titulo: 'El dominio figura en una lista pública de phishing',
    explicacion: 'Otras personas lo reportaron como engaño. Las listas pueden tener errores o estar desactualizadas, pero conviene tratarlo como peligroso.',
    evidencia: { dominio: hallado, servicio: 'Phishing.Database', listaDescargada: fechaEnTexto(lista.fecha) },
    confianza: 'media',
    attack: ['T1566.002'],
    categoria: 'reputacion',
  })];
}
