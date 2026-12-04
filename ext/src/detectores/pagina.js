// Detectores sobre el contenido de la página. Son funciones puras: reciben la página ya validada
// (ver validar-pagina.js) y las listas, y devuelven señales.
//
// `datos` = las listas de url.js más { urgencia, proveedoresIdentidad, marcosConocidos }

import { senal } from './senal.js';
import { detectarTextoVsDestino } from './url.js';
import { descomponerURL, esIPPrivada, esqueleto, mezclaAlfabetos } from '../dominio.js';

const dominioDe = (u) => u.dominioRegistrado ?? u.host;
const marcaDe = (dominio, datos) => datos.marcas.find((m) => m.dominios.includes(dominio)) ?? null;
/** Deja el texto comparable y deshace dos trampas: caracteres invisibles y letras de otro alfabeto. */
const normalizar = (t) => t.replace(/\p{Cf}/gu, '')
  .replace(/\p{L}+/gu, (palabra) => (mezclaAlfabetos(palabra) ? esqueleto(palabra) : palabra))
  .toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contienePalabra = (texto, palabra) => new RegExp(`(^|[^a-z0-9])${escapar(palabra)}($|[^a-z0-9])`).test(texto);
const todosLosCampos = (p) => [...p.formularios.flatMap((f) => f.campos), ...p.camposSueltos];
// Algunas páginas disfrazan el campo como texto, pero lo siguen declarando como contraseña.
const esContrasena = (c) => c.tipo === 'password' || /(current|new)-password/.test(c.autocompletar);
const pideContrasena = (p) => todosLosCampos(p).some(esContrasena);

/** Mismo sitio, o dos dominios de la misma marca. */
function mismoDueno(a, b, datos) {
  if (dominioDe(a) === dominioDe(b)) return true;
  const marca = marcaDe(dominioDe(a), datos);
  return Boolean(marca?.dominios.includes(dominioDe(b)));
}

function esProveedorDeIdentidad(u, datos) {
  return datos.proveedoresIdentidad.some((p) => (p.startsWith('.') ? u.host.endsWith(p) : u.host === p));
}

function formularioExterno(p, u, datos) {
  for (const form of p.formularios) {
    if (!form.campos.some(esContrasena)) continue;
    for (const accion of [form.accion, ...form.accionesDeBotones].filter(Boolean)) {
      const porCorreo = accion.startsWith('mailto:');
      const destino = porCorreo ? null : descomponerURL(accion, datos.listaSufijos);
      if (!porCorreo && !destino) continue;
      const ajeno = porCorreo || (!mismoDueno(u, destino, datos) && !esProveedorDeIdentidad(destino, datos));
      const sinCifrar = destino?.protocolo === 'http:' && u.protocolo === 'https:';
      if (!ajeno && !sinCifrar) continue;
      return [senal('formulario-credenciales-externo', {
        titulo: ajeno
          ? 'El formulario envía tu contraseña a otro dominio'
          : 'El formulario envía tu contraseña sin cifrar',
        explicacion: ajeno
          ? 'Esta página pide contraseña, pero los datos se mandan a un destino distinto del que ves en la barra.'
          : 'La página usa HTTPS, pero la contraseña viaja por HTTP y cualquiera en el camino puede leerla.',
        evidencia: { accion, dominioPagina: dominioDe(u) },
        confianza: 'alta',
        attack: ['T1566.002', 'T1056.003'],
        categoria: 'pagina',
      })];
    }
  }
  return [];
}

function formularioSinHttps(p, u) {
  if (u.protocolo !== 'http:' || !pideContrasena(p)) return [];
  if (u.host === 'localhost' || (u.esIP && esIPPrivada(u.host))) return [];
  return [senal('formulario-credenciales-http', {
    titulo: 'Pide contraseña en una página sin HTTPS',
    explicacion: 'Lo que escribas viaja sin cifrar. Un servicio serio no pide contraseñas así.',
    evidencia: { url: u.href },
    confianza: 'alta',
    attack: ['T1566.002'],
    categoria: 'pagina',
  })];
}

const CLASES_SENSIBLES = [
  ['número de tarjeta', 'cc-number', /card ?num|numero de (la )?tarjeta|n(ro|um)\.? ?(de )?tarjeta|credit ?card/],
  ['código de la tarjeta (CVV)', 'cc-csc', /(^|[^a-z])(cvv2?|cvc2?)($|[^a-z])|codigo de seguridad de (la )?tarjeta/],
  ['código o token de verificación', 'one-time-code', /clave (token|bancaria|de(l)? (banco|cajero)|fiscal)|(^|[^a-z])(otp|2fa|token|pin)($|[^a-z])|codigo (sms|de verificacion)/],
  ['frase semilla o clave privada', null, /seed ?phrase|frase (semilla|de recuperacion)|recovery ?phrase|private ?key|clave privada|(12|24) (palabras|words)|mnemonic/],
];

function datosSensibles(p) {
  const pedidos = new Set();
  for (const c of todosLosCampos(p)) {
    const descripcion = normalizar(`${c.nombre} ${c.pista}`.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' '));
    for (const [nombre, autocompletar, patron] of CLASES_SENSIBLES) {
      if ((autocompletar && c.autocompletar.includes(autocompletar)) || patron.test(descripcion)) pedidos.add(nombre);
    }
  }
  if (pedidos.size === 0) return [];
  return [senal('pide-datos-sensibles', {
    titulo: 'Pide datos muy sensibles',
    explicacion: 'Con estos datos se puede vaciar una cuenta o tomar su control. Entrégalos solo si llegaste al sitio por tu cuenta.',
    evidencia: { campos: [...pedidos] },
    confianza: 'media',
    attack: ['T1056.003'],
    categoria: 'pagina',
  })];
}

// "Continuar con Google" es un botón de acceso, no una suplantación.
const ACCESO_CON_TERCEROS = /(continu\w*|inicia\w* sesion|ingresa\w*|acced\w*|registr\w*|sign ?(in|up)|log ?in) (con|with) [a-z0-9]+( (libre|pago|x))?/g;

function marcaSuplantada(p, u, datos) {
  if (marcaDe(dominioDe(u), datos)) return [];
  const sensibles = datosSensibles(p).length > 0;
  const contrasena = pideContrasena(p);
  // Sin pedir datos, nombrar una marca es normal: noticias, tutoriales, reseñas.
  if (!contrasena && !sensibles) return [];

  const limpiar = (t) => normalizar(t).replace(ACCESO_CON_TERCEROS, ' ');
  const logos = p.imagenes.filter((i) => i.ancho >= 80);
  const fuentes = [
    ['el título', limpiar(p.titulo)],
    ['un encabezado', limpiar(p.encabezados.join(' | '))],
    ['el logo', limpiar(logos.map((i) => i.alt).join(' | '))],
  ];

  for (const [donde, contenido] of fuentes) {
    for (const marca of datos.marcas) {
      const textos = (marca.textos ?? [marca.nombre, ...marca.claves]).map(normalizar);
      const hallado = textos.find((t) => contienePalabra(contenido, t));
      if (!hallado) continue;
      return [armarMarca(marca, donde, hallado, u, contrasena)];
    }
  }
  for (const logo of logos) {
    const origen = descomponerURL(logo.src, datos.listaSufijos);
    const marca = origen && marcaDe(dominioDe(origen), datos);
    if (marca && /logo/i.test(logo.src)) return [armarMarca(marca, 'el logo cargado desde su sitio', logo.src, u, contrasena)];
  }
  return [];
}

function armarMarca(marca, donde, texto, u, contrasena) {
  return senal('marca-suplantada', {
    titulo: `La página se presenta como ${marca.nombre} en un dominio ajeno`,
    explicacion: `Usa el nombre o el logo de ${marca.nombre} y pide datos, pero "${dominioDe(u)}" no es uno de sus dominios.`,
    evidencia: { marca: marca.nombre, apareceEn: donde, texto, dominioPagina: dominioDe(u), pideContrasena: contrasena },
    confianza: donde === 'el título' ? 'alta' : 'media',
    attack: ['T1656', 'T1036'],
    categoria: 'pagina',
  });
}

function faviconAjeno(p, u, datos) {
  if (marcaDe(dominioDe(u), datos)) return [];
  for (const icono of p.iconos) {
    const origen = descomponerURL(icono, datos.listaSufijos);
    if (!origen || /\/(s2\/favicons|faviconv2)/i.test(origen.camino)) continue;
    const marca = marcaDe(dominioDe(origen), datos);
    if (!marca) continue;
    return [senal('favicon-ajeno', {
      titulo: `El ícono de la pestaña se carga desde ${marca.nombre}`,
      explicacion: 'La página toma prestado el ícono de una marca conocida para parecer suya.',
      evidencia: { icono, dominioPagina: dominioDe(u) },
      confianza: 'media',
      attack: ['T1036'],
      categoria: 'pagina',
    })];
  }
  return [];
}

function urgencia(p, datos) {
  const contenido = normalizar(`${p.titulo} ${p.encabezados.join(' ')} ${p.texto}`);
  const frases = datos.urgencia.filter((f) => contenido.includes(f)).slice(0, 3);
  if (frases.length === 0) return [];
  return [senal('urgencia-presion', {
    titulo: 'Usa urgencia o amenazas para apurarte',
    explicacion: 'Meter prisa o miedo busca que actúes sin revisar. Detente y comprueba por otro canal.',
    evidencia: { frases },
    confianza: 'baja',
    attack: ['T1566'],
    categoria: 'pagina',
  })];
}

const OFUSCACION = [
  ['ejecuta texto decodificado', /(eval|Function|document\.write(ln)?)\s*\(\s*(window\.)?(atob|unescape|decodeURIComponent|String\.fromCharCode)\s*\(/],
  ['decodifica un bloque largo en base64', /atob\s*\(\s*["'`][A-Za-z0-9+/=]{800}/],
  ['decodifica un bloque largo con %', /unescape\s*\(\s*["'`](%[0-9a-fA-F]{2}){60}/],
  ['contiene texto escrito en hexadecimal', /(\\x[0-9a-fA-F]{2}){120}/],
];

function codigoOfuscado(p) {
  for (const script of p.scripts) {
    for (const [tecnica, patron] of OFUSCACION) {
      const hallazgo = patron.exec(script);
      if (!hallazgo) continue;
      return [senal('codigo-ofuscado', {
        titulo: 'Tiene código escondido a propósito',
        explicacion: 'El código está disfrazado para que no se entienda qué hace. Algunos sitios legítimos también lo hacen.',
        evidencia: { tecnica, fragmento: script.slice(hallazgo.index, hallazgo.index + 120) },
        confianza: 'baja',
        attack: ['T1027'],
        categoria: 'pagina',
      })];
    }
  }
  return [];
}

const BLOQUEOS = [
  /addEventListener\s*\(\s*["'](contextmenu|selectstart)["'][\s\S]{0,120}?(preventDefault|return\s+false)/,
  /(document|window|body|documentElement)\.on(contextmenu|selectstart)\s*=[\s\S]{0,120}?(preventDefault|return\s+false)/,
  /(keyCode\s*===?\s*123|key\s*===?\s*["']F12["'])[\s\S]{0,120}?(preventDefault|return\s+false)/,
];

function bloqueoDeUsuario(p) {
  const atributo = p.manejadores.find((m) => /return\s+false|preventDefault/.test(m.codigo));
  let fragmento = atributo ? `on${atributo.evento}="${atributo.codigo}"` : null;
  for (const script of fragmento ? [] : p.scripts) {
    const hallazgo = BLOQUEOS.map((b) => b.exec(script)).find(Boolean);
    if (hallazgo) {
      fragmento = hallazgo[0].slice(0, 150);
      break;
    }
  }
  if (!fragmento) return [];
  return [senal('clic-derecho-bloqueado', {
    titulo: 'Bloquea el clic derecho o las herramientas del navegador',
    explicacion: 'Impedir que revises la página es una forma de dificultar que se descubra el engaño.',
    evidencia: { fragmento },
    confianza: 'baja',
    attack: ['T1027'],
    categoria: 'pagina',
  })];
}

function marcoInvisible(p, u, datos) {
  for (const marco of p.marcos) {
    if (!marco.oculto) continue;
    const origen = descomponerURL(marco.src, datos.listaSufijos);
    if (!origen || mismoDueno(u, origen, datos)) continue;
    const dominio = dominioDe(origen);
    if (marcaDe(dominio, datos) || datos.marcosConocidos.includes(dominio)) continue;
    return [senal('iframe-invisible', {
      titulo: 'Carga contenido oculto desde otro sitio',
      explicacion: 'Hay un marco que no se ve y trae contenido de un tercero.',
      evidencia: { src: marco.src },
      confianza: 'baja',
      attack: ['T1189'],
      categoria: 'pagina',
    })];
  }
  return [];
}

const EJECUTABLE = /\.(exe|scr|iso|lnk|hta|msi|bat|cmd|vbs)$/i;
const REDIRIGE_A_EJECUTABLE = /(location(\.href)?\s*=|location\.(assign|replace)\s*\(|window\.open\s*\()\s*["'`]([^"'`\s]{1,500}\.(exe|scr|iso|lnk|hta|msi|bat|vbs))(\?[^"'`]{0,200})?["'`]/i;

function descargaRiesgosa(p, u, datos) {
  const archivoDe = (href) => descomponerURL(href, datos.listaSufijos)?.camino ?? '';
  const refresco = p.refrescos
    .map((r) => /url\s*=\s*["']?([^"'\s]+)/i.exec(r)?.[1])
    .find((r) => r && EJECUTABLE.test(r.split(/[?#]/)[0]));
  const porScript = refresco ? null : p.scripts.map((s) => REDIRIGE_A_EJECUTABLE.exec(s)?.[4]).find(Boolean);
  const automatica = refresco ?? porScript;
  const enlace = automatica ? null : p.enlaces.find((a) => {
    const archivo = archivoDe(a.href);
    return EJECUTABLE.test(archivo) || (a.descarga && /\.js$/i.test(archivo));
  });
  if (!automatica && !enlace) return [];

  return [senal('descarga-automatica', {
    titulo: automatica ? 'Intenta descargar un programa sin que lo pidas' : 'Ofrece descargar un archivo que puede ejecutar código',
    explicacion: 'Abrir un programa descargado es una de las formas más comunes de infectar un equipo.',
    evidencia: { archivo: automatica ?? enlace.href },
    confianza: refresco ? 'alta' : 'media',
    attack: ['T1204.002'],
    categoria: 'pagina',
  })];
}

function enlacesEnganosos(p, u, datos) {
  const hallazgos = p.enlaces.flatMap((a) => detectarTextoVsDestino(a, datos));
  if (hallazgos.length === 0) return [];
  return [{
    ...hallazgos[0],
    categoria: 'pagina',
    evidencia: { cantidad: hallazgos.length, ejemplos: hallazgos.slice(0, 3).map((h) => h.evidencia) },
  }];
}

/** Analiza el contenido de una página ya validada. */
export function detectarPagina(p, datos) {
  const u = descomponerURL(p.url, datos.listaSufijos);
  if (!u) return { senales: [], pideContrasena: false };
  return {
    pideContrasena: pideContrasena(p),
    senales: [
      ...formularioExterno(p, u, datos),
      ...formularioSinHttps(p, u),
      ...marcaSuplantada(p, u, datos),
      ...faviconAjeno(p, u, datos),
      ...datosSensibles(p),
      ...urgencia(p, datos),
      ...codigoOfuscado(p),
      ...bloqueoDeUsuario(p),
      ...marcoInvisible(p, u, datos),
      ...descargaRiesgosa(p, u, datos),
      ...enlacesEnganosos(p, u, datos),
    ],
  };
}
