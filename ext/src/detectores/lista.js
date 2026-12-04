// Compara el dominio de la página y los de sus recursos con listas ya descargadas. No consulta nada.
//
// `lista` = { fuentes: { id: { contiene(dominio): boolean, fecha: string } } } o nada, si está apagada.

import { fechaEnTexto } from './fecha.js';
import { senal } from './senal.js';
import { entradaDeConfianza } from '../confianza.js';
import { descomponerURL } from '../dominio.js';
import { FUENTES } from '../lista-amenazas.js';

// De la más grave a la menos grave: si un dominio está en varias, cuenta una sola vez, por la primera.
const AMENAZAS = [
  ['malware', 'en-lista-de-malware', {
    titulo: 'El dominio figura como distribuidor de programas dañinos',
    explicacion: 'URLhaus registra sitios desde los que se descargan virus y otros programas dañinos. No descargues ni abras nada que venga de aquí.',
    attack: ['T1608.001', 'T1189'],
  }],
  ['phishing', 'en-lista-de-phishing', {
    titulo: 'El dominio figura en una lista pública de phishing',
    explicacion: 'Otras personas lo reportaron como engaño. Las listas pueden tener errores o estar desactualizadas, pero conviene tratarlo como peligroso.',
    attack: ['T1566.002'],
  }],
  ['amenazas', 'en-lista-de-amenazas', {
    titulo: 'El dominio figura en una lista pública de amenazas',
    explicacion: 'La lista reúne sitios de programas dañinos, engaños y fraudes. A veces incluye plataformas enteras por una sola página mala.',
    attack: ['T1566.002', 'T1189'],
  }],
  ['estafas', 'en-lista-de-estafas', {
    titulo: 'El dominio figura como estafa o tienda falsa',
    explicacion: 'Está reportado como tienda falsa, trampa de suscripción u otro fraude. No pagues ni entregues datos sin comprobarlo.',
    attack: ['T1583.001', 'T1656'],
  }],
];

const nombreDe = (id) => FUENTES.find((f) => f.id === id).nombre;

/**
 * Nombres que se pueden buscar en una lista, del más específico al más general. Quedan fuera las marcas
 * conocidas y las plataformas compartidas: las listas las incluyen por una página puntual y marcar el
 * dominio entero sería un falso positivo.
 */
export function candidatosDeLista(u, datos, dominiosConfianza = []) {
  if (!u) return [];
  const registrado = u.dominioRegistrado;
  if (entradaDeConfianza(u, dominiosConfianza) || datos.marcas.some((m) => m.dominios.includes(registrado))) {
    return [];
  }
  const compartidos = new Set([...datos.excepcionesLista, ...datos.acortadores, ...datos.alojamientos]);
  return [...new Set([u.host, u.host.replace(/^www\./, ''), registrado])]
    .filter((nombre) => nombre && !compartidos.has(nombre));
}

function buscar(lista, id, candidatos) {
  const fuente = lista.fuentes[id];
  return fuente ? candidatos.find((nombre) => fuente.contiene(nombre)) : undefined;
}

export function detectarEnLista(texto, datos, lista, dominiosConfianza) {
  if (!lista) return [];
  const candidatos = candidatosDeLista(descomponerURL(texto, datos.listaSufijos), datos, dominiosConfianza);
  const hallazgos = AMENAZAS.map(([id, idSenal, textos]) => ({ id, idSenal, textos, dominio: buscar(lista, id, candidatos) }))
    .filter((h) => h.dominio);
  const [principal, ...resto] = hallazgos;
  if (!principal) return [];
  const { attack, ...textos } = principal.textos;
  return [senal(principal.idSenal, {
    ...textos,
    evidencia: {
      dominio: principal.dominio,
      servicio: nombreDe(principal.id),
      ...(resto.length ? { tambienEn: resto.map((h) => nombreDe(h.id)) } : {}),
      listaDescargada: fechaEnTexto(lista.fuentes[principal.id].fecha),
    },
    confianza: 'media',
    attack,
    categoria: 'reputacion',
  })];
}

// Cargar una imagen de un dominio listado es mucho menos grave que ejecutar su código.
const EJECUTAN = new Set(['script', 'marco', 'pedido']);

/**
 * Terceros de los que la página carga contenido. Devuelve { amenazas, mineros, publicidad }, cada uno
 * como lista de { dominio, servicio }.
 */
export function revisarRecursos(pagina, datos, lista, dominiosConfianza) {
  const hallado = { amenazas: new Map(), mineros: new Map(), publicidad: new Map() };
  const propia = descomponerURL(pagina.url, datos.listaSufijos);
  if (lista && propia) {
    const recursos = [...pagina.recursos, ...pagina.marcos.map((m) => ({ url: m.src, tipo: 'marco' })),
      { url: pagina.url, tipo: 'pagina' }];
    for (const recurso of recursos) {
      const u = descomponerURL(recurso.url, datos.listaSufijos);
      if (!u) continue;
      const esLaPagina = recurso.tipo === 'pagina';
      if (!esLaPagina && (u.dominioRegistrado ?? u.host) === (propia.dominioRegistrado ?? propia.host)) continue;
      const candidatos = candidatosDeLista(u, datos, dominiosConfianza);
      const anotar = (grupo, id) => {
        const dominio = buscar(lista, id, candidatos);
        if (dominio && !hallado[grupo].has(dominio)) hallado[grupo].set(dominio, nombreDe(id));
        return Boolean(dominio);
      };
      anotar('mineros', 'mineros');
      anotar('publicidad', 'publicidad');
      // El dominio de la propia página ya se evalúa en detectarEnLista.
      if (!esLaPagina && EJECUTAN.has(recurso.tipo) && !datos.marcosConocidos.includes(u.dominioRegistrado)) {
        AMENAZAS.some(([id]) => anotar('amenazas', id));
      }
    }
  }
  return Object.fromEntries(Object.entries(hallado)
    .map(([grupo, mapa]) => [grupo, [...mapa].map(([dominio, servicio]) => ({ dominio, servicio }))]));
}

const resumir = (hallazgos) => ({
  dominios: hallazgos.slice(0, 5).map((h) => h.dominio),
  servicio: [...new Set(hallazgos.map((h) => h.servicio))].join(', '),
});

export function detectarRecursos({ amenazas, mineros }) {
  const senales = [];
  if (amenazas.length) {
    senales.push(senal('recurso-de-amenaza', {
      titulo: 'Carga contenido de un dominio reportado como peligroso',
      explicacion: 'La página trae código o datos de un sitio que figura en listas de amenazas. Puede estar comprometida o mostrar anuncios maliciosos.',
      evidencia: resumir(amenazas),
      confianza: 'media',
      attack: ['T1189'],
      categoria: 'pagina',
    }));
  }
  if (mineros.length) {
    senales.push(senal('minero-de-criptomonedas', {
      titulo: 'Usa tu equipo para minar criptomonedas',
      explicacion: 'La página carga un programa que consume tu procesador y tu batería para generar dinero para otra persona.',
      evidencia: resumir(mineros),
      confianza: 'media',
      attack: ['T1496.001'],
      categoria: 'pagina',
    }));
  }
  return senales;
}
