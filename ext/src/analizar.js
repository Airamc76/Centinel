// Punto de entrada del análisis: junta los detectores y calcula el veredicto.
import { descomponerURL } from './dominio.js';
import { claveDeConfianza, entradaDeConfianza } from './confianza.js';
import { detectarAvisos } from './detectores/avisos.js';
import { detectarEnganos } from './detectores/enganos.js';
import { detectarEnLista, detectarRecursos, revisarRecursos } from './detectores/lista.js';
import { detectarPagina } from './detectores/pagina.js';
import { detectarReputacion } from './detectores/reputacion.js';
import { detectarTextoVsDestino, detectarURL } from './detectores/url.js';
import { puntuar } from './puntaje.js';
import { validarPagina } from './validar-pagina.js';

/** Cómo se trata un dominio y qué puede hacer la persona al respecto. */
function confianzaDe(u, datos, propios) {
  const guardada = entradaDeConfianza(u, propios) ?? null;
  return {
    contexto: {
      elegida: Boolean(guardada),
      confiable: datos.marcas.some((m) => m.dominios.includes(u.dominioRegistrado)),
    },
    resumen: { guardada, ofrecida: guardada ? null : claveDeConfianza(u, datos) },
  };
}

/** Qué se pudo preguntar en línea, para que el panel lo diga. */
function resumenEnLinea(consulta) {
  if (!consulta) return null;
  const todas = ['el DNS de seguridad', ...(consulta.dominio ? ['la antigüedad del dominio'] : [])];
  return { consultadas: todas.filter((c) => !consulta.fallidas.includes(c)), fallidas: consulta.fallidas };
}

/**
 * `crudo` = lo que devolvió extraerPagina(). Devuelve { analizable: false } si no es una página web.
 */
export function analizarPagina(crudo, datos, { dominiosConfianza = [], lista = null, consultas = null } = {}) {
  const pagina = validarPagina(crudo);
  const u = pagina && descomponerURL(pagina.url, datos.listaSufijos);
  // El visor de PDF no tiene un DOM que analizar.
  if (!u || pagina.tipo === 'application/pdf') return { analizable: false };

  const contenido = detectarPagina(pagina, datos);
  const terceros = revisarRecursos(pagina, datos, lista, dominiosConfianza);
  const enganos = detectarEnganos(pagina);
  // Un minero escrito en la página y otro cargado desde fuera son el mismo problema.
  const recursos = detectarRecursos(terceros).filter((s) => !enganos.some((e) => e.id === s.id));
  const confianza = confianzaDe(u, datos, dominiosConfianza);
  return {
    analizable: true,
    url: u.href,
    dominio: u.dominioRegistrado ?? u.host,
    confianza: confianza.resumen,
    enLinea: resumenEnLinea(consultas),
    avisos: detectarAvisos(pagina, datos, terceros.publicidad),
    ...puntuar([
      ...detectarEnLista(pagina.url, datos, lista, dominiosConfianza), ...detectarReputacion(consultas),
      ...detectarURL(pagina.url, datos), ...contenido.senales, ...enganos, ...recursos,
    ], { ...confianza.contexto, pideContrasena: contenido.pideContrasena }),
  };
}

/** Analiza un enlace sin abrirlo. `texto` es lo que muestra el enlace, si se conoce. */
export function analizarEnlace(href, datos, { texto = '', dominiosConfianza = [], lista = null, consultas = null } = {}) {
  const u = descomponerURL(href, datos.listaSufijos);
  if (!u) return { analizable: false };
  const confianza = confianzaDe(u, datos, dominiosConfianza);
  return {
    analizable: true,
    url: u.href,
    dominio: u.dominioRegistrado ?? u.host,
    confianza: confianza.resumen,
    enLinea: resumenEnLinea(consultas),
    ...puntuar([
      ...detectarEnLista(href, datos, lista, dominiosConfianza), ...detectarReputacion(consultas),
      ...detectarURL(href, datos), ...detectarTextoVsDestino({ texto, href }, datos),
    ], confianza.contexto),
  };
}
