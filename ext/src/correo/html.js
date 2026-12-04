// Saca texto, enlaces y formularios del HTML de un correo. No usa el navegador, así que nada se
// ejecuta ni se descarga, y recorre el texto una sola vez para que un correo armado a propósito no
// pueda trabar el análisis.

const MAXIMO = { enlaces: 300, formularios: 20, campos: 100, atributos: 60 };
const NOMBRADAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ', iquest: '¿', iexcl: '¡' };

export const sinEntidades = (texto) => texto.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});?/gi, (todo, nombre) => {
  if (nombre[0] !== '#') return NOMBRADAS[nombre.toLowerCase()] ?? todo;
  const codigo = nombre[1].toLowerCase() === 'x' ? parseInt(nombre.slice(2), 16) : Number(nombre.slice(1));
  return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : todo;
});

const ESPACIO = /\s/;

/** Lee los atributos desde `i` y devuelve [atributos, posición posterior a ">"]. */
function atributos(html, i) {
  const lista = Object.create(null);
  let cantidad = 0;
  while (i < html.length && html[i] !== '>') {
    if (ESPACIO.test(html[i]) || html[i] === '/') {
      i++;
      continue;
    }
    let j = i + 1;
    while (j < html.length && !ESPACIO.test(html[j]) && !'=/>'.includes(html[j])) j++;
    const nombre = html.slice(i, j).toLowerCase();
    while (ESPACIO.test(html[j] ?? '')) j++;
    let valor = '';
    if (html[j] === '=') {
      j++;
      while (ESPACIO.test(html[j] ?? '')) j++;
      if (html[j] === '"' || html[j] === "'") {
        const fin = html.indexOf(html[j], j + 1);
        valor = html.slice(j + 1, fin < 0 ? html.length : fin);
        j = fin < 0 ? html.length : fin + 1;
      } else {
        let fin = j;
        while (fin < html.length && !ESPACIO.test(html[fin]) && html[fin] !== '>') fin++;
        valor = html.slice(j, fin);
        j = fin;
      }
    }
    if (cantidad++ < MAXIMO.atributos) lista[nombre] ??= sinEntidades(valor.slice(0, 2048));
    i = j;
  }
  return [lista, i + 1];
}

export function leerHtml(html) {
  const texto = [];
  const enlaces = [];
  const formularios = [];
  const camposSueltos = [];
  let enlace = null;
  let formulario = null;
  const cerrarEnlace = () => {
    if (enlace && enlaces.length < MAXIMO.enlaces) {
      enlaces.push({ href: enlace.href, texto: sinEntidades(enlace.texto.join(' ')).replace(/\s+/g, ' ').trim().slice(0, 200) });
    }
    enlace = null;
  };
  const anotarTexto = (trozo) => {
    if (!trozo.trim()) return;
    texto.push(trozo);
    if (enlace && enlace.texto.length < 50) enlace.texto.push(trozo.slice(0, 200));
  };

  let i = 0;
  while (i < html.length) {
    const menor = html.indexOf('<', i);
    if (menor < 0) {
      anotarTexto(html.slice(i));
      break;
    }
    anotarTexto(html.slice(i, menor));
    if (html.startsWith('<!--', menor)) {
      const fin = html.indexOf('-->', menor + 4);
      i = fin < 0 ? html.length : fin + 3;
      continue;
    }
    const cierra = html[menor + 1] === '/';
    let j = menor + (cierra ? 2 : 1);
    if (!/[a-z!?]/i.test(html[j] ?? '')) {
      anotarTexto('<');
      i = menor + 1;
      continue;
    }
    while (j < html.length && !ESPACIO.test(html[j]) && html[j] !== '/' && html[j] !== '>') j++;
    // Se pasa a minúsculas solo el nombre: en el texto completo algunas letras cambian de largo.
    const etiqueta = html.slice(menor + (cierra ? 2 : 1), j).toLowerCase();
    const [attr, siguiente] = atributos(html, j);
    i = siguiente;

    if (cierra) {
      if (etiqueta === 'a') cerrarEnlace();
      if (etiqueta === 'form') formulario = null;
    } else if (etiqueta === 'script' || etiqueta === 'style') {
      const cierre = new RegExp(`</${etiqueta}`, 'gi');
      cierre.lastIndex = i;
      i = cierre.exec(html)?.index ?? html.length;
    } else if (etiqueta === 'a' || etiqueta === 'area') {
      cerrarEnlace();
      if (attr.href) enlace = { href: attr.href.trim(), texto: [] };
      if (etiqueta === 'area') cerrarEnlace();
    } else if (etiqueta === 'form') {
      formulario = { accion: (attr.action ?? '').trim(), accionesDeBotones: [], campos: [] };
      if (formularios.length < MAXIMO.formularios) formularios.push(formulario);
    } else if (etiqueta === 'input') {
      const campo = { tipo: (attr.type ?? 'text').toLowerCase(), nombre: attr.name ?? '', pista: attr.placeholder ?? '', autocompletar: (attr.autocomplete ?? '').toLowerCase() };
      const destino = formulario?.campos ?? camposSueltos;
      if (destino.length < MAXIMO.campos) destino.push(campo);
    }
  }
  cerrarEnlace();
  return { texto: sinEntidades(texto.join(' ')).replace(/\s+/g, ' ').trim(), enlaces, formularios, camposSueltos };
}
