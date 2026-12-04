// Detectores de URL y dominio. Son funciones puras: reciben texto y listas, devuelven señales.
//
// `datos` = { listaSufijos, marcas, tldRiesgo, acortadores, palabrasGancho, alojamientos }

import { senal } from './senal.js';
import {
  decodificarPunycode, descomponerURL, distanciaEdicion, esIPPrivada, esqueleto, mezclaAlfabetos,
} from '../dominio.js';

function marcaDe(dominioRegistrado, marcas) {
  return marcas.find((m) => m.dominios.includes(dominioRegistrado)) ?? null;
}

function* clavesDeMarcas(marcas) {
  for (const marca of marcas) {
    for (const clave of marca.claves) {
      yield { marca, clave, comun: marca.comunes?.includes(clave) ?? false };
    }
  }
}

// Un nombre así de largo no aparece por casualidad dentro de otro.
const LARGO_DISTINTIVO = 7;

const trozos = (texto) => texto.split(/[.-]/).filter(Boolean);
const tieneGancho = (texto, datos) => datos.palabrasGancho.some((p) => texto.includes(p));
const tldDe = (sufijo) => sufijo.split('.').pop();

function detectarHomografo(u, datos) {
  const etiquetas = u.host.split('.').filter((e) => e.startsWith('xn--'));
  if (etiquetas.length === 0) return [];
  const legibles = etiquetas.map((e) => decodificarPunycode(e.slice(4)) ?? e);

  let imitada = null;
  for (const texto of legibles) {
    const piezas = [texto, ...texto.split('-')];
    imitada = [...clavesDeMarcas(datos.marcas)]
      .find(({ clave }) => piezas.some((p) => esqueleto(p) === esqueleto(clave)));
    if (imitada) break;
  }
  const mezcla = legibles.some(mezclaAlfabetos);
  const evidencia = { host: u.host, seVeComo: u.hostLegible };

  if (!imitada && !mezcla) {
    return [senal('dominio-internacional', {
      titulo: 'El dominio usa caracteres internacionales',
      explicacion: 'El nombre incluye letras fuera del alfabeto inglés. Suele ser legítimo, pero conviene leerlo con atención.',
      evidencia,
      confianza: 'baja',
      attack: [],
      categoria: 'dominio',
    })];
  }
  return [senal('homografo-idn', {
    titulo: imitada
      ? `El dominio imita a ${imitada.marca.nombre} con letras parecidas`
      : 'El dominio mezcla alfabetos para parecer otro',
    explicacion: 'Se usan letras que a la vista parecen las habituales, pero son otros caracteres y llevan a un sitio distinto.',
    evidencia: imitada ? { ...evidencia, marca: imitada.marca.nombre } : evidencia,
    confianza: 'alta',
    attack: ['T1583.001', 'T1036'],
    categoria: 'dominio',
  })];
}

/** Busca la marca que un dominio registrado intenta copiar con un error de escritura. */
function buscarImitacion(u, datos) {
  const piezas = [...new Set([u.etiqueta, ...u.etiqueta.split('-')])];
  const claves = [...clavesDeMarcas(datos.marcas)];
  // Un nombre que es exactamente el de una marca nunca cuenta como error de escritura de otra.
  const exactas = new Set(claves.map((c) => c.clave));

  for (const { marca, clave } of claves) {
    for (const pieza of piezas) {
      if (pieza === clave || exactas.has(pieza) || marca.excepciones?.includes(pieza)) continue;
      if (clave.length >= 4 && esqueleto(pieza) === esqueleto(clave)) {
        return { marca, clave, pieza, tecnica: 'caracteres que se confunden' };
      }
      const limite = clave.length >= 10 ? 2 : clave.length >= 6 ? 1 : 0;
      if (limite && distanciaEdicion(pieza, clave) <= limite) {
        return { marca, clave, pieza, tecnica: 'letras cambiadas, agregadas u omitidas' };
      }
    }
  }
  return null;
}

function detectarTyposquatting(u, datos) {
  let hallazgo = buscarImitacion(u, datos);
  if (!hallazgo && datos.tldRiesgo.includes(tldDe(u.sufijo))) {
    const exacta = [...clavesDeMarcas(datos.marcas)].find((c) => !c.comun && c.clave === u.etiqueta);
    if (exacta) hallazgo = { ...exacta, pieza: u.etiqueta, tecnica: 'mismo nombre con otra terminación' };
  }
  if (!hallazgo) return [];

  return [senal('typosquatting', {
    titulo: `El dominio se parece al de ${hallazgo.marca.nombre}, pero no es`,
    explicacion: `"${u.dominioRegistrado}" no pertenece a ${hallazgo.marca.nombre}. Está escrito para que se confunda a simple vista.`,
    evidencia: {
      dominio: u.dominioRegistrado,
      imita: hallazgo.marca.dominios[0],
      tecnica: hallazgo.tecnica,
    },
    confianza: 'alta',
    attack: ['T1583.001'],
    categoria: 'dominio',
  })];
}

function detectarCombosquatting(u, datos) {
  const partes = u.etiqueta.split('-');
  const hallazgo = [...clavesDeMarcas(datos.marcas)].find(({ marca, clave, comun }) => {
    if (u.etiqueta === clave || marca.excepciones?.some((e) => e.includes(clave) && u.etiqueta.includes(e))) return false;
    const resto = u.etiqueta.replace(clave, ' ');
    if (partes.includes(clave)) return !comun || tieneGancho(resto, datos);
    // En una palabra común, el nombre pegado solo cuenta al inicio: "pineapple" no es Apple.
    if (comun && !partes.some((p) => p.startsWith(clave))) return false;
    if (!comun && clave.length >= LARGO_DISTINTIVO) return u.etiqueta.includes(clave);
    return clave.length >= 5 && u.etiqueta.includes(clave) && tieneGancho(resto, datos);
  });
  if (!hallazgo) return [];

  return [senal('combosquatting', {
    titulo: `El dominio agrega palabras al nombre de ${hallazgo.marca.nombre}`,
    explicacion: `"${u.dominioRegistrado}" contiene el nombre de ${hallazgo.marca.nombre}, pero no es uno de sus dominios conocidos.`,
    evidencia: { dominio: u.dominioRegistrado, marca: hallazgo.marca.nombre, oficial: hallazgo.marca.dominios[0] },
    confianza: 'media',
    attack: ['T1583.001', 'T1036'],
    categoria: 'dominio',
  })];
}

function detectarMarcaFueraDeLugar(u, datos) {
  const sub = `.${u.subdominio}.`;
  // Solo el camino: una marca en los parámetros de una búsqueda no engaña a nadie.
  const segmentos = new Set(u.camino.toLowerCase().split('/'));

  // En un hosting de terceros o una terminación riesgosa, la marca en el camino pesa más.
  const sitioDudoso = u.alojamiento || datos.tldRiesgo.includes(tldDe(u.sufijo));
  const palabrasDelCamino = u.camino.toLowerCase().split(/[^a-z0-9]+/);
  const caminoConGancho = sitioDudoso && tieneGancho(u.camino.toLowerCase(), datos);

  for (const marca of datos.marcas) {
    const completo = marca.dominios.find((d) => [`.${d}.`, `.${d}-`, `.${d.replaceAll('.', '-')}.`, `.${d.replaceAll('.', '-')}-`]
      .some((forma) => sub.includes(forma)));
    const enRuta = completo ? null : marca.dominios.find((d) => segmentos.has(d));
    // En un alojamiento de terceros, el nombre elegido por quien publica es el primero.
    const nombres = u.alojamiento ? [...trozos(u.subdominio), u.etiqueta] : trozos(u.subdominio);
    const clave = completo || enRuta ? null : marca.claves.find((c) => {
      if (marca.comunes?.includes(c)) return nombres.includes(c) && tieneGancho(u.host.replace(c, ' '), datos);
      return nombres.includes(c) || (c.length >= LARGO_DISTINTIVO && u.subdominio.includes(c));
    });
    const claveEnCamino = completo || enRuta || clave || !caminoConGancho ? null
      : marca.claves.find((c) => !marca.comunes?.includes(c) && palabrasDelCamino.includes(c));
    if (!completo && !enRuta && !clave && !claveEnCamino) continue;

    return [senal('marca-en-subdominio', {
      titulo: `El nombre de ${marca.nombre} aparece donde no manda`,
      explicacion: u.alojamiento && clave === u.etiqueta
        ? `"${u.sufijo}" permite que cualquiera cree un sitio. Que se llame "${clave}" no significa que sea de ${marca.nombre}.`
        : `El sitio real es "${u.dominioRegistrado}". El texto de ${marca.nombre} está ${enRuta || claveEnCamino ? 'en la ruta' : 'antes del dominio'} para dar confianza.`,
      evidencia: { host: u.host, dominioReal: u.dominioRegistrado, textoUsado: completo ?? enRuta ?? clave ?? claveEnCamino },
      confianza: completo ? 'alta' : 'media',
      attack: ['T1036'],
      categoria: 'dominio',
    })];
  }
  return [];
}

function detectarAcortador(u, datos) {
  if (!datos.acortadores.includes(u.host.replace(/^www\./, ''))) return [];
  return [senal('acortador', {
    titulo: 'El enlace está acortado',
    explicacion: 'Un acortador oculta el destino final hasta que se abre el enlace.',
    evidencia: { url: u.href },
    confianza: 'baja',
    attack: ['T1608.005'],
    categoria: 'url',
  })];
}

function detectarAlojamiento(u, datos) {
  const propio = datos.alojamientos.includes(u.dominioRegistrado) && u.subdominio && u.subdominio !== 'www';
  if (!u.alojamiento && !propio) return [];
  return [senal('alojamiento-gratuito', {
    titulo: 'El sitio está en un servicio donde cualquiera puede publicar',
    explicacion: 'Hay muchos sitios legítimos así, pero una empresa o un banco no suele pedir datos desde ellos.',
    evidencia: { servicio: propio ? u.dominioRegistrado : u.sufijo },
    confianza: 'baja',
    attack: ['T1583.006'],
    categoria: 'dominio',
  })];
}

/** Analiza una URL suelta y devuelve sus señales. */
export function detectarURL(texto, datos) {
  const u = descomponerURL(texto, datos.listaSufijos);
  if (!u) return [];
  const senales = [];

  if (u.usuario) {
    senales.push(senal('arroba-en-url', {
      titulo: 'La URL usa "@" para disfrazar el destino',
      explicacion: 'Todo lo que va antes de la "@" se ignora al abrir la página. El sitio real es lo que viene después.',
      evidencia: { url: u.href, antesDeLaArroba: u.usuario, destinoReal: u.host },
      confianza: u.usuario.includes('.') ? 'alta' : 'media',
      attack: ['T1036'],
      categoria: 'url',
    }));
  }

  if (u.esIP) {
    if (!esIPPrivada(u.host)) {
      senales.push(senal('ip-como-host', {
        titulo: 'La dirección es una IP, no un dominio',
        explicacion: 'Los servicios conocidos usan nombres de dominio. Una IP pública en la barra es inusual.',
        evidencia: { ip: u.host },
        confianza: 'media',
        attack: ['T1583'],
        categoria: 'url',
      }));
    }
    return senales;
  }

  if (!u.dominioRegistrado) return senales;
  senales.push(...detectarAcortador(u, datos));
  if (marcaDe(u.dominioRegistrado, datos.marcas)) return senales;

  const homografo = detectarHomografo(u, datos);
  senales.push(...homografo);

  // Una sola señal sobre el nombre registrado, para no puntuar dos veces el mismo engaño.
  if (!homografo.some((s) => s.id === 'homografo-idn')) {
    const typo = detectarTyposquatting(u, datos);
    senales.push(...(typo.length ? typo : detectarCombosquatting(u, datos)));
  }
  senales.push(...detectarMarcaFueraDeLugar(u, datos));
  senales.push(...detectarAlojamiento(u, datos));

  if (datos.tldRiesgo.includes(tldDe(u.sufijo))) {
    senales.push(senal('tld-riesgo', {
      titulo: `La terminación ".${tldDe(u.sufijo)}" se abusa con frecuencia`,
      explicacion: 'Esta terminación de dominio aparece a menudo en campañas de phishing. Por sí sola no prueba nada.',
      evidencia: { dominio: u.dominioRegistrado },
      confianza: 'baja',
      attack: [],
      categoria: 'dominio',
    }));
  }
  return senales;
}

// Terminaciones que casi siempre son nombres de archivo cuando aparecen sueltas en un texto.
const PARECE_ARCHIVO = /\.(zip|mov|md|sh|py|pl|rs|so|ai|app)$/i;
const NOMBRES_TECNICOS = new Set(['asp.net', 'vb.net', 'ado.net', 'socket.io']);

function destinoQueMuestra(texto, datos) {
  const limpio = texto.trim().replace(/[.,;:)]+$/, '');
  if (limpio.length > 300 || /\s/.test(limpio) || limpio.includes('@') || !limpio.includes('.')) return null;
  const explicito = /^(https?:\/\/|www\.)/i.test(limpio);
  if (!explicito && (PARECE_ARCHIVO.test(limpio) || NOMBRES_TECNICOS.has(limpio.toLowerCase()))) return null;
  const u = descomponerURL(/^https?:\/\//i.test(limpio) ? limpio : `http://${limpio}`, datos.listaSufijos);
  return u?.dominioRegistrado && u.conocido ? u : null;
}

/** El texto visible de un enlace muestra un dominio y el href lleva a otro. */
export function detectarTextoVsDestino({ texto, href }, datos) {
  const mostrado = destinoQueMuestra(texto, datos);
  const real = mostrado && descomponerURL(href, datos.listaSufijos);
  if (!real) return [];
  const destino = real.dominioRegistrado ?? real.host;
  if (destino === mostrado.dominioRegistrado) return [];
  const marca = marcaDe(mostrado.dominioRegistrado, datos.marcas);
  if (marca?.dominios.includes(destino)) return [];

  return [senal('texto-vs-destino', {
    titulo: 'El enlace muestra un sitio y lleva a otro',
    explicacion: `El texto dice "${mostrado.dominioRegistrado}", pero al hacer clic se abre "${destino}".`,
    evidencia: { textoVisible: texto.trim(), destinoReal: real.href },
    confianza: 'alta',
    attack: ['T1566.002'],
    categoria: 'url',
  })];
}

/** `cadena` = URLs recorridas en orden, empezando por la original. */
export function detectarRedirecciones(cadena, datos) {
  if (cadena.length < 2) return [];
  const saltos = cadena.length - 1;
  const dominios = new Set(cadena.map((href) => {
    const u = descomponerURL(href, datos.listaSufijos);
    if (!u) return null;
    const dominio = u.dominioRegistrado ?? u.host;
    return marcaDe(dominio, datos.marcas)?.nombre ?? dominio;
  }).filter(Boolean));
  if (saltos <= 3 && dominios.size < 3) return [];

  return [senal('redirecciones-encadenadas', {
    titulo: 'El enlace salta por varias direcciones',
    explicacion: 'Encadenar redirecciones sirve para esconder el destino y esquivar filtros.',
    evidencia: { saltos, cadena },
    confianza: 'media',
    attack: ['T1608.005'],
    categoria: 'url',
  })];
}
