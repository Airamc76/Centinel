// Utilidades puras sobre dominios: Public Suffix List, punycode, alfabetos y parecido entre nombres.

const SOLO_ASCII = /^[\x00-\x7f]*$/;

/** Convierte un nombre con caracteres no ASCII a su forma punycode. Devuelve null si no es válido. */
function aAscii(nombre) {
  if (SOLO_ASCII.test(nombre)) return nombre.toLowerCase();
  try {
    return new URL(`http://${nombre}`).hostname;
  } catch {
    return null;
  }
}

/** Lee el texto de public_suffix_list.dat y lo deja listo para consultar. */
export function crearListaSufijos(texto) {
  const lista = { reglas: new Set(), comodines: new Set(), excepciones: new Set(), privados: new Set() };
  let enPrivados = false;
  for (const linea of texto.split('\n')) {
    // La sección privada son sufijos de empresas que alojan sitios de terceros (github.io, web.app).
    if (linea.includes('===BEGIN PRIVATE DOMAINS===')) enPrivados = true;
    let regla = linea.trim().split(/\s/)[0];
    if (!regla || regla.startsWith('//')) continue;
    let destino = lista.reglas;
    if (regla.startsWith('!')) {
      destino = lista.excepciones;
      regla = regla.slice(1);
    } else if (regla.startsWith('*.')) {
      destino = lista.comodines;
      regla = regla.slice(2);
    }
    const ascii = aAscii(regla);
    if (!ascii) continue;
    destino.add(ascii);
    if (enPrivados) lista.privados.add(ascii);
  }
  return lista;
}

/**
 * Separa un host (ya en ASCII y minúsculas) en sufijo público, dominio registrado y subdominio.
 * `conocido` indica si el sufijo figura en la lista o salió de la regla por defecto.
 * `alojamiento` indica que cualquiera puede crear un sitio bajo ese sufijo.
 */
export function separarDominio(host, lista) {
  const etiquetas = host.split('.');
  let inicioSufijo = etiquetas.length - 1;
  let conocido = false;
  let regla = null;

  for (let i = 0; i < etiquetas.length; i++) {
    const candidato = etiquetas.slice(i).join('.');
    const padre = etiquetas.slice(i + 1).join('.');
    if (lista.excepciones.has(candidato)) {
      inicioSufijo = i + 1;
      regla = padre;
      conocido = true;
      break;
    }
    if (lista.reglas.has(candidato) || (padre && lista.comodines.has(padre))) {
      inicioSufijo = i;
      regla = lista.reglas.has(candidato) ? candidato : padre;
      conocido = true;
      break;
    }
  }

  const sufijo = etiquetas.slice(inicioSufijo).join('.');
  const alojamiento = lista.privados.has(regla);
  if (inicioSufijo === 0) {
    return { sufijo, dominioRegistrado: null, etiqueta: null, subdominio: '', conocido, alojamiento };
  }
  return {
    sufijo,
    dominioRegistrado: etiquetas.slice(inicioSufijo - 1).join('.'),
    etiqueta: etiquetas[inicioSufijo - 1],
    subdominio: etiquetas.slice(0, inicioSufijo - 1).join('.'),
    conocido,
    alojamiento,
  };
}

/** Decodifica una etiqueta punycode sin el prefijo "xn--" (RFC 3492). Devuelve null si está mal formada. */
export function decodificarPunycode(entrada) {
  const BASE = 36;
  const salida = [];
  const corte = entrada.lastIndexOf('-');
  for (let j = 0; j < corte; j++) salida.push(entrada.charCodeAt(j));

  let n = 128;
  let i = 0;
  let sesgo = 72;
  let pos = corte > 0 ? corte + 1 : 0;

  while (pos < entrada.length) {
    const anterior = i;
    let w = 1;
    for (let k = BASE; ; k += BASE) {
      if (pos >= entrada.length) return null;
      const c = entrada.charCodeAt(pos++);
      let digito;
      if (c >= 48 && c <= 57) digito = c - 22;
      else if (c >= 65 && c <= 90) digito = c - 65;
      else if (c >= 97 && c <= 122) digito = c - 97;
      else return null;
      i += digito * w;
      const t = Math.min(26, Math.max(1, k - sesgo));
      if (digito < t) break;
      w *= BASE - t;
      if (!Number.isSafeInteger(i) || !Number.isSafeInteger(w)) return null;
    }
    const largo = salida.length + 1;
    let delta = Math.floor((i - anterior) / (anterior === 0 ? 700 : 2));
    delta += Math.floor(delta / largo);
    let k = 0;
    while (delta > 455) {
      delta = Math.floor(delta / 35);
      k += BASE;
    }
    sesgo = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / largo);
    if (n > 0x10ffff) return null;
    i %= largo;
    salida.splice(i++, 0, n);
  }
  return String.fromCodePoint(...salida);
}

/** Muestra un host con sus etiquetas punycode ya decodificadas. */
export function hostLegible(host) {
  return host
    .split('.')
    .map((e) => (e.startsWith('xn--') ? decodificarPunycode(e.slice(4)) ?? e : e))
    .join('.');
}

/** Indica si un texto mezcla letras latinas con alfabetos que tienen letras casi idénticas. */
export function mezclaAlfabetos(texto) {
  return /\p{Script=Latin}/u.test(texto)
    && /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}]/u.test(texto);
}

// Letras de otros alfabetos y dígitos que a simple vista pasan por una letra latina.
const CONFUNDIBLES = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  ѕ: 's', і: 'i', ј: 'j', ӏ: 'l', ԁ: 'd', ԛ: 'q', ԝ: 'w', һ: 'h', ґ: 'r', г: 'r',
  α: 'a', ι: 'i', κ: 'k', ν: 'v', ο: 'o', ρ: 'p', τ: 't', υ: 'u', χ: 'x',
  ɑ: 'a', ɡ: 'g', ı: 'i', ո: 'n', ս: 'u', օ: 'o',
  0: 'o', 1: 'l', 3: 'e', 4: 'a', 5: 's',
};

/** Reduce un nombre a "como se ve": quita tildes y unifica caracteres que se confunden. */
export function esqueleto(texto) {
  const sinTildes = texto.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
  return Array.from(sinTildes, (c) => CONFUNDIBLES[c] ?? c)
    .join('')
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w');
}

/** Distancia de edición con transposición de letras vecinas (alineación óptima). */
export function distanciaEdicion(a, b) {
  let previa2 = [];
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const actual = [i];
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      actual[j] = Math.min(previa[j] + 1, actual[j - 1] + 1, previa[j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        actual[j] = Math.min(actual[j], previa2[j - 2] + 1);
      }
    }
    previa2 = previa;
    previa = actual;
  }
  return previa[b.length];
}

function esIPv4(host) {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(host);
}

/** IP de red local o del propio equipo (routers, paneles internos). */
export function esIPPrivada(host) {
  if (host.startsWith('[')) return /^\[(::1\]|f[cd]|fe80)/.test(host);
  if (!esIPv4(host)) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31)
    || (a === 169 && b === 254);
}

// Topes para que una dirección hostil no congele el análisis.
const LARGO_MAXIMO_URL = 8192;
const LARGO_MAXIMO_HOST = 253;

/** Descompone una URL http o https. Devuelve null si no se puede analizar. */
export function descomponerURL(texto, lista) {
  if (typeof texto !== 'string') return null;
  let url;
  try {
    url = new URL(texto.slice(0, LARGO_MAXIMO_URL));
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = url.hostname.replace(/\.$/, '');
  if (host.length > LARGO_MAXIMO_HOST) return null;
  const esIP = host.startsWith('[') || esIPv4(host);
  const partes = esIP
    ? { sufijo: '', dominioRegistrado: null, etiqueta: null, subdominio: '', conocido: false, alojamiento: false }
    : separarDominio(host, lista);

  return {
    href: url.href,
    protocolo: url.protocol,
    usuario: url.username,
    host,
    hostLegible: hostLegible(host),
    camino: url.pathname,
    esIP,
    ...partes,
  };
}
