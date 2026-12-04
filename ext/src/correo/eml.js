// Lee un mensaje en formato .eml (RFC 5322 y MIME). Todo el archivo es no confiable: se recorre sin
// ejecutar nada y con topes de tamaño, profundidad y cantidad de partes.

export const LIMITE_BYTES = 10 * 1024 * 1024;
const MAXIMO = { profundidad: 8, partes: 150, cabeceras: 500, texto: 200000, html: 1500000, adjuntos: 50 };

/** Cada byte pasa a un carácter, para poder separar partes sin romper ninguna codificación. */
function aBinario(bytes) {
  const trozos = [];
  for (let i = 0; i < bytes.length; i += 0x8000) trozos.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)));
  return trozos.join('');
}
function aBytes(binario) {
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i) & 0xff;
  return bytes;
}

function decodificar(binario, juego = 'utf-8') {
  try {
    return new TextDecoder(juego).decode(aBytes(binario));
  } catch {
    return new TextDecoder().decode(aBytes(binario));
  }
}

function deBase64(texto) {
  const limpio = texto.replace(/[^A-Za-z0-9+/]/g, '');
  try {
    return atob(limpio.slice(0, limpio.length - (limpio.length % 4 === 1 ? 1 : 0)));
  } catch {
    return '';
  }
}

const deCitado = (texto) => texto.replace(/=\r?\n/g, '').replace(/=([0-9A-Fa-f]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

/** "=?utf-8?B?…?=" en asuntos y nombres (RFC 2047). */
function palabrasCodificadas(valor) {
  return valor
    .replace(/(=\?[^?]{1,40}\?[bqBQ]\?[^?]{0,2000}\?=)\s+(?==\?)/g, '$1')
    .replace(/=\?([^?*]{1,40})(?:\*[^?]{0,20})?\?([bqBQ])\?([^?]{0,2000})\?=/g, (_, juego, tipo, contenido) => decodificar(
      tipo.toLowerCase() === 'b' ? deBase64(contenido) : deCitado(contenido.replace(/_/g, ' ')), juego,
    ));
}

function separar(binario) {
  const corte = /\r?\n\r?\n/.exec(binario);
  return corte ? [binario.slice(0, corte.index), binario.slice(corte.index + corte[0].length)] : [binario, ''];
}

/** Devuelve [nombre en minúsculas, valor] en orden de aparición, uniendo las líneas continuadas. */
function leerCabeceras(bloque) {
  const lista = [];
  for (const linea of bloque.slice(0, 200000).split(/\r?\n/)) {
    if (/^[ \t]/.test(linea) && lista.length) {
      lista.at(-1)[1] += ` ${linea.trim()}`;
    } else {
      const dos = linea.indexOf(':');
      if (dos > 0 && lista.length < MAXIMO.cabeceras) lista.push([linea.slice(0, dos).trim().toLowerCase(), linea.slice(dos + 1).trim()]);
    }
  }
  return lista.map(([nombre, valor]) => [nombre, palabrasCodificadas(decodificar(valor.slice(0, 8000)))]);
}

const cabecera = (lista, nombre) => lista.find(([n]) => n === nombre)?.[1] ?? '';

/** "text/html; charset=utf-8" → { valor, parametros }. Entiende los nombres largos de RFC 2231. */
function conParametros(texto) {
  const partes = texto.slice(0, 2000).match(/(?:"(?:\\.|[^"\\])*"|[^;"])+/g) ?? [];
  const parametros = Object.create(null);
  for (const parte of partes.slice(1, 40)) {
    const igual = parte.indexOf('=');
    if (igual < 0) continue;
    let nombre = parte.slice(0, igual).trim().toLowerCase();
    let valor = parte.slice(igual + 1).trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
    const extendido = nombre.endsWith('*');
    nombre = nombre.replace(/\*(\d+)?\*?$/, '');
    if (extendido) {
      valor = valor.replace(/^[^']{0,40}'[^']{0,20}'/, '');
      try {
        valor = decodeURIComponent(valor);
      } catch {
        // Si la codificación está mal, se muestra tal como llegó.
      }
    }
    parametros[nombre] = (parametros[nombre] ?? '') + valor;
  }
  return { valor: (partes[0] ?? '').trim().toLowerCase(), parametros };
}

function partesDe(cuerpo, limite) {
  const marca = `--${limite}`;
  const partes = [];
  let inicio = cuerpo.indexOf(marca);
  while (inicio >= 0 && partes.length < MAXIMO.partes) {
    if (cuerpo.startsWith('--', inicio + marca.length)) break;
    const desde = cuerpo.indexOf('\n', inicio + marca.length);
    if (desde < 0) break;
    const fin = cuerpo.indexOf(marca, desde);
    partes.push(cuerpo.slice(desde + 1, fin < 0 ? undefined : fin).replace(/\r?\n$/, ''));
    inicio = fin;
  }
  return partes;
}

function recorrer(binario, correo, profundidad) {
  if (profundidad > MAXIMO.profundidad || correo.partes++ > MAXIMO.partes) return;
  const [bloque, cuerpo] = separar(binario);
  const cabeceras = leerCabeceras(bloque);
  const tipo = conParametros(cabecera(cabeceras, 'content-type') || 'text/plain');
  const disposicion = conParametros(cabecera(cabeceras, 'content-disposition'));

  if (tipo.valor.startsWith('multipart/') && tipo.parametros.boundary) {
    for (const parte of partesDe(cuerpo, tipo.parametros.boundary)) recorrer(parte, correo, profundidad + 1);
    return;
  }
  const codificacion = cabecera(cabeceras, 'content-transfer-encoding').toLowerCase();
  const contenido = codificacion === 'base64' ? deBase64(cuerpo) : codificacion === 'quoted-printable' ? deCitado(cuerpo) : cuerpo;
  const nombre = palabrasCodificadas(disposicion.parametros.filename ?? tipo.parametros.name ?? '');
  const esAdjunto = disposicion.valor === 'attachment' || Boolean(nombre);

  if (tipo.valor === 'message/rfc822') {
    agregarAdjunto(correo, nombre || 'mensaje-adjunto.eml', tipo.valor, contenido);
    recorrer(contenido, correo, profundidad + 1);
  } else if (!esAdjunto && tipo.valor === 'text/html') {
    correo.html = (correo.html + decodificar(contenido, tipo.parametros.charset)).slice(0, MAXIMO.html);
  } else if (!esAdjunto && (tipo.valor === 'text/plain' || !tipo.valor)) {
    correo.texto = (correo.texto + decodificar(contenido, tipo.parametros.charset)).slice(0, MAXIMO.texto);
  } else if (esAdjunto) {
    agregarAdjunto(correo, nombre || 'sin-nombre', tipo.valor, contenido);
  }
}

function agregarAdjunto(correo, nombre, tipo, contenido) {
  if (correo.adjuntos.length < MAXIMO.adjuntos) {
    correo.adjuntos.push({ nombre: nombre.slice(0, 200), tipo: tipo.slice(0, 100), bytes: aBytes(contenido) });
  }
}

/** "Nombre <a@b.com>" → { nombre, direccion }. Toma el primer destinatario de la lista. */
export function leerDireccion(valor) {
  const angulos = /<([^<>\s]{1,320})>/.exec(valor);
  const direccion = angulos?.[1] ?? /[^\s<>(),;:"']{1,64}@[^\s<>(),;:"']{1,255}/.exec(valor)?.[0] ?? '';
  const nombre = (angulos ? valor.slice(0, angulos.index) : '').trim().replace(/^"|"$/g, '').trim();
  return { nombre: nombre.slice(0, 200), direccion: direccion.toLowerCase() };
}

/** Devuelve las partes del correo, o null si el archivo no parece un mensaje. */
export function leerCorreo(bytes) {
  if (bytes.length > LIMITE_BYTES) return null;
  const binario = aBinario(bytes).replace(/^\xEF\xBB\xBF/, '').replace(/^From [^\n]*\n/, '');
  const cabeceras = leerCabeceras(separar(binario)[0]);
  const conocidas = new Set(['from', 'subject', 'date', 'received', 'message-id', 'to']);
  if (cabeceras.filter(([n]) => conocidas.has(n)).length < 2) return null;

  const correo = { texto: '', html: '', adjuntos: [], partes: 0 };
  recorrer(binario, correo, 0);
  return {
    cabeceras,
    asunto: cabecera(cabeceras, 'subject').slice(0, 300),
    fecha: cabecera(cabeceras, 'date').slice(0, 100),
    de: leerDireccion(cabecera(cabeceras, 'from')),
    responderA: leerDireccion(cabecera(cabeceras, 'reply-to')),
    // Solo la primera: es la que agregó el último servidor. Las de más abajo puede haberlas escrito cualquiera.
    resultadosDeAutenticacion: cabecera(cabeceras, 'authentication-results'),
    texto: correo.texto,
    html: correo.html,
    adjuntos: correo.adjuntos,
  };
}
