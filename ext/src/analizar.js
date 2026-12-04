// Punto de entrada del análisis: junta los detectores y calcula el veredicto.
import { descomponerURL } from './dominio.js';
import { detectarEnLista } from './detectores/lista.js';
import { detectarPagina } from './detectores/pagina.js';
import { detectarTextoVsDestino, detectarURL } from './detectores/url.js';
import { puntuar } from './puntaje.js';
import { validarPagina } from './validar-pagina.js';

function esDeConfianza(u, datos, propios) {
  if (!u.dominioRegistrado) return false;
  return propios.includes(u.dominioRegistrado)
    || datos.marcas.some((m) => m.dominios.includes(u.dominioRegistrado));
}

/**
 * `crudo` = lo que devolvió extraerPagina(). Devuelve { analizable: false } si no es una página web.
 */
export function analizarPagina(crudo, datos, { dominiosConfianza = [], lista = null } = {}) {
  const pagina = validarPagina(crudo);
  const u = pagina && descomponerURL(pagina.url, datos.listaSufijos);
  // El visor de PDF no tiene un DOM que analizar.
  if (!u || pagina.tipo === 'application/pdf') return { analizable: false };

  const contenido = detectarPagina(pagina, datos);
  return {
    analizable: true,
    url: u.href,
    dominio: u.dominioRegistrado ?? u.host,
    ...puntuar([...detectarEnLista(pagina.url, datos, lista, dominiosConfianza), ...detectarURL(pagina.url, datos), ...contenido.senales], {
      confiable: esDeConfianza(u, datos, dominiosConfianza),
      pideContrasena: contenido.pideContrasena,
    }),
  };
}

/** Analiza un enlace sin abrirlo. `texto` es lo que muestra el enlace, si se conoce. */
export function analizarEnlace(href, datos, { texto = '', dominiosConfianza = [], lista = null } = {}) {
  const u = descomponerURL(href, datos.listaSufijos);
  if (!u) return { analizable: false };
  return {
    analizable: true,
    url: u.href,
    dominio: u.dominioRegistrado ?? u.host,
    ...puntuar([...detectarEnLista(href, datos, lista, dominiosConfianza), ...detectarURL(href, datos), ...detectarTextoVsDestino({ texto, href }, datos)], {
      confiable: esDeConfianza(u, datos, dominiosConfianza),
    }),
  };
}
