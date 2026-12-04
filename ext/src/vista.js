// Dibuja el panel a partir del estado. No usa APIs de la extensión y todo lo que viene de una página
// entra como texto, nunca como HTML.
import { ICONOS } from './iconos.js';
import { enlacesDeInvestigacion } from './investigar.js';

const SVG = 'http://www.w3.org/2000/svg';

function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor !== null && valor !== undefined) nodo.setAttribute(nombre, valor);
  }
  nodo.append(...hijos.flat(Infinity).filter((h) => h !== null && h !== undefined));
  return nodo;
}

function icono(nombre, clase = '') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icono ${clase}`);
  svg.setAttribute('aria-hidden', 'true');
  for (const [etiqueta, atributos] of ICONOS[nombre]) {
    const parte = document.createElementNS(SVG, etiqueta);
    for (const [k, v] of Object.entries(atributos)) parte.setAttribute(k, v);
    svg.append(parte);
  }
  return svg;
}

/** Los caracteres invisibles o que invierten el texto se muestran con su código: no pueden engañar al panel. */
export const aLaVista = (valor) => String(valor)
  .replace(/[\p{Cc}\p{Cf}]/gu, (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}]`)
  .slice(0, 400);

const NIVELES = {
  'sin-senales': {
    icono: 'shield', titulo: 'Sin señales de riesgo',
    pagina: 'No encontré señales, pero eso no garantiza que sea seguro. Si llegaste desde un mensaje inesperado, entra al servicio escribiendo su dirección.',
    enlace: 'Solo revisé la dirección, sin abrir la página, y muchos engaños no se notan ahí. Si no lo esperabas, no lo abras.',
  },
  'bajo': {
    icono: 'info', titulo: 'Riesgo bajo',
    pagina: 'Hay detalles que conviene mirar. Comprueba que la dirección sea la que esperabas antes de escribir datos.',
    enlace: 'Hay detalles que conviene mirar. Ábrelo solo si sabes quién lo envió y por qué.',
  },
  'medio': {
    icono: 'triangle-alert', titulo: 'Riesgo medio',
    pagina: 'Desconfía. No escribas contraseñas ni datos de pago hasta confirmarlo por otro medio.',
    enlace: 'Desconfía. Antes de abrirlo, confirma por otro medio con quien lo envió.',
  },
  'alto': {
    icono: 'shield-alert', titulo: 'Riesgo alto',
    pagina: 'No escribas ningún dato. Cierra la pestaña y entra al servicio desde su dirección oficial. Si ya escribiste tu contraseña, cámbiala ahora.',
    enlace: 'No abras este enlace. Si viene de un servicio que usas, entra desde su dirección oficial.',
  },
  'critico': {
    icono: 'octagon-x', titulo: 'Riesgo crítico',
    pagina: 'Cierra la pestaña sin escribir nada. Si ya escribiste una contraseña o datos de pago, cambia la contraseña y avisa a tu banco.',
    enlace: 'No abras este enlace y elimina el mensaje que lo trajo.',
  },
};

const ETIQUETAS = {
  accion: 'Se envía a', dominioPagina: 'Dominio de la página', url: 'Dirección', host: 'Nombre completo',
  seVeComo: 'Se ve como', marca: 'Marca', dominio: 'Dominio', imita: 'Imita a', tecnica: 'Técnica',
  oficial: 'Dominio oficial', dominioReal: 'Dominio real', textoUsado: 'Texto usado', ip: 'IP',
  antesDeLaArroba: 'Antes de la @', destinoReal: 'Destino real', textoVisible: 'Texto visible',
  cantidad: 'Enlaces afectados', ejemplos: 'Ejemplos', saltos: 'Saltos', cadena: 'Recorrido',
  campos: 'Campos pedidos', apareceEn: 'Aparece en', texto: 'Coincidencia', pideContrasena: 'Pide contraseña',
  icono: 'Ícono', frases: 'Frases', fragmento: 'Fragmento', src: 'Origen', archivo: 'Archivo', servicio: 'Servicio',
  listaDescargada: 'Lista descargada el', tambienEn: 'También en', dominios: 'Dominios', instrucciones: 'Instrucciones',
  registrado: 'Registrado el', antiguedad: 'Antigüedad',
};

function valorDeEvidencia(valor) {
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
  if (Array.isArray(valor)) return el('ul', {}, valor.slice(0, 6).map((v) => el('li', {}, valorDeEvidencia(v))));
  if (valor && typeof valor === 'object') return tablaDeEvidencia(valor);
  return aLaVista(valor);
}

function tablaDeEvidencia(evidencia) {
  return el('dl', { class: 'evidencia' }, Object.entries(evidencia).flatMap(([clave, valor]) => [
    el('dt', {}, ETIQUETAS[clave] ?? clave),
    el('dd', {}, valorDeEvidencia(valor)),
  ]));
}

const enlaceAttack = (id) => el('a', {
  href: `https://attack.mitre.org/techniques/${id.replace('.', '/')}/`,
  target: '_blank', rel: 'noopener noreferrer', class: 'tecnica',
}, id, icono('external-link'), el('span', { class: 'solo-lectores' }, ' (se abre en otra pestaña)'));

const SOLIDEZ = {
  solida: { nombre: 'Evidencia sólida', resumen: 'evidencia sólida', explicacion: 'La mayor parte del puntaje viene de hechos claros y comprobables.' },
  moderada: { nombre: 'Evidencia moderada', resumen: 'evidencia moderada', explicacion: 'La mayor parte del puntaje viene de indicios que conviene revisar, porque a veces aparecen en sitios legítimos.' },
  debil: { nombre: 'Evidencia débil', resumen: 'evidencia débil', explicacion: 'La mayor parte del puntaje viene de indicios que también son comunes en sitios legítimos.' },
};

function filaDeSenal(s, indice, resaltar) {
  const fila = el('details', { class: 'senal' },
    el('summary', {},
      el('span', { class: 'puntos' }, `+${s.aporte}`, el('span', { class: 'solo-lectores' }, ' puntos:')),
      el('span', { class: 'senal-titulo' }, aLaVista(s.titulo)),
      icono('chevron-down', 'despliegue')),
    el('div', { class: 'detalle' },
      el('p', {}, aLaVista(s.explicacion)),
      tablaDeEvidencia(s.evidencia),
      el('p', { class: 'meta' },
        s.aporte < s.peso ? `Peso ${s.peso}, suma ${s.aporte} · ` : null,
        SOLIDEZ[s.solidez]?.nombre,
        s.attack.length ? [' · MITRE ATT&CK: ', s.attack.map(enlaceAttack)] : null)));
  fila.style.setProperty('--orden', Math.min(indice, 8));
  for (const [evento, activo] of [['pointerenter', true], ['pointerleave', false], ['focusin', true], ['focusout', false]]) {
    fila.addEventListener(evento, () => resaltar(indice, activo));
  }
  return el('li', {}, fila);
}

/** Cada tramo es una señal y su ancho son los puntos que aporta. */
function barraDeEvidencia(resultado) {
  const tramos = resultado.senales.filter((s) => s.aporte > 0).map((s) => ({ puntos: s.aporte, nombre: s.titulo, senal: s }));
  if (resultado.ajuste) tramos.push({ puntos: resultado.ajuste.puntos, nombre: resultado.ajuste.motivo, clase: 'ajuste' });

  const nodos = tramos.map((t, i) => {
    const tramo = el('span', { class: `tramo ${t.clase ?? ''}`, title: `+${t.puntos}: ${aLaVista(t.nombre)}` });
    tramo.style.setProperty('--puntos', t.puntos);
    tramo.style.setProperty('--orden', Math.min(i, 8));
    return tramo;
  });
  const barra = el('div', {
    class: 'barra', role: 'img',
    'aria-label': `${resultado.puntaje} de 100 puntos. ${tramos.length ? 'El detalle de cada punto está en la lista de señales.' : ''}`,
  }, nodos);
  const escala = el('div', { class: 'escala', 'aria-hidden': 'true' }, [0, 30, 55, 80, 100].map((n) => {
    const marca = el('span', {}, String(n));
    marca.style.setProperty('--en', n);
    return marca;
  }));
  return {
    nodo: el('div', { class: 'medidor' }, barra, escala),
    resaltar: (indice, activo) => nodos[indice]?.classList.toggle('resaltado', activo),
  };
}

function boton(texto, nombreIcono, alPulsar, clase = 'primario') {
  const nodo = el('button', { type: 'button', class: `boton ${clase}` }, icono(nombreIcono), el('span', {}, texto));
  nodo.addEventListener('click', alPulsar);
  return nodo;
}

function seccionInvestigar(resultado) {
  const consulta = enlacesDeInvestigacion(resultado.url);
  if (!consulta) return null;
  return el('details', { class: 'senal investigar' },
    el('summary', {},
      el('span', { class: 'senal-titulo' }, 'Investigar en otras fuentes'),
      icono('chevron-down', 'despliegue')),
    el('div', { class: 'detalle' },
      el('p', {}, 'Cada enlace se abre en otra pestaña y le entrega a ese servicio solo este nombre:'),
      el('p', { class: 'dominio' }, aLaVista(consulta.host)),
      el('ul', { class: 'fuentes' }, consulta.enlaces.map((e) => el('li', {},
        el('a', { href: e.url, target: '_blank', rel: 'noopener noreferrer', class: 'fuente' },
          e.nombre, icono('external-link'), el('span', { class: 'solo-lectores' }, ' (se abre en otra pestaña)')))))));
}

/** Lo que conviene saber aunque no sume puntos. */
function seccionAvisos(avisos) {
  if (!avisos?.length) return null;
  return el('section', { class: 'avisos', 'aria-labelledby': 'avisos-titulo' },
    el('h3', { id: 'avisos-titulo' }, 'Publicidad y rastreo'),
    el('p', { class: 'nota-topes' }, 'No suma puntos al riesgo.'),
    el('ul', {}, avisos.map((a) => el('li', {},
      el('h4', {}, a.titulo),
      el('p', {}, a.texto),
      el('p', { class: 'dominio' }, aLaVista(a.dominios.join(', ')))))));
}

function notaEnLinea(enLinea) {
  if (!enLinea) return null;
  const frases = [
    enLinea.consultadas.length ? `En línea se consultó ${enLinea.consultadas.join(' y ')}.` : null,
    enLinea.fallidas.length ? `No respondió ${enLinea.fallidas.join(' ni ')}: ese control no se hizo.` : null,
  ].filter(Boolean);
  return el('p', { class: 'nota-ajuste' }, frases.join(' '));
}

function vistaResultado({ resultado, tipo }, acciones) {
  const nivel = NIVELES[resultado.nivel.id];
  const esEnlace = tipo === 'enlace';
  const barra = barraDeEvidencia(resultado);
  const cantidad = resultado.senales.length;
  const solidez = resultado.puntaje ? SOLIDEZ[resultado.solidez] : null;

  return [
    el('section', { class: 'veredicto', 'data-nivel': resultado.nivel.id, 'aria-labelledby': 'veredicto-titulo' },
      esEnlace ? el('p', { class: 'origen' }, 'Enlace analizado sin abrirlo') : null,
      el('div', { class: 'veredicto-cabeza' },
        icono(nivel.icono, 'icono-nivel'),
        el('h2', { id: 'veredicto-titulo', tabindex: '-1' }, nivel.titulo)),
      el('p', { class: 'cifra' },
        el('strong', {}, String(resultado.puntaje)), ' de 100',
        solidez ? ` · ${solidez.resumen}` : null),
      solidez ? el('p', { class: 'nota-solidez' }, solidez.explicacion) : null,
      el('p', { class: 'dominio' }, aLaVista(esEnlace ? resultado.url : resultado.dominio)),
      barra.nodo,
      notaEnLinea(resultado.enLinea),
      resultado.ajuste ? el('p', { class: 'nota-ajuste' }, `El tramo punteado suma ${resultado.ajuste.puntos} puntos: ${resultado.ajuste.motivo}`) : null),
    el('section', { class: 'consejo', 'aria-labelledby': 'consejo-titulo' },
      el('h3', { id: 'consejo-titulo' }, 'Qué hacer'),
      el('p', {}, esEnlace ? nivel.enlace : nivel.pagina)),
    cantidad ? el('section', { 'aria-labelledby': 'senales-titulo' },
      el('h3', { id: 'senales-titulo' }, cantidad === 1 ? '1 señal' : `${cantidad} señales`),
      resultado.senales.some((s) => s.aporte < s.peso)
        ? el('p', { class: 'nota-topes' }, 'Algunas suman menos de su peso porque el puntaje tiene topes.') : null,
      el('ol', { class: 'senales' }, resultado.senales.map((s, i) => filaDeSenal(s, i, barra.resaltar)))) : null,
    seccionAvisos(resultado.avisos),
    seccionInvestigar(resultado),
    el('div', { class: 'acciones' },
      boton(esEnlace ? 'Analizar esta página' : 'Analizar de nuevo', 'refresh-cw', acciones.analizar, 'secundario')),
  ];
}

function vistaMensaje(nombreIcono, titulo, texto, accion) {
  return el('section', { class: 'mensaje' },
    icono(nombreIcono, 'icono-mensaje'),
    el('h2', { id: 'veredicto-titulo', tabindex: '-1' }, titulo),
    el('p', {}, texto),
    accion);
}

const VISTAS = {
  inicial: (_, a) => vistaMensaje('mouse-pointer-click', 'Sin analizar',
    'Haz clic en el ícono de Centinel en la barra del navegador para revisar esta pestaña. También puedes analizar un enlace con el clic derecho.',
    boton('Analizar esta pestaña', 'refresh-cw', a.analizar)),
  analizando: (e) => [
    vistaMensaje('shield', e.tipo === 'enlace' ? 'Analizando el enlace…' : 'Analizando la página…', 'Esto tarda unos instantes.'),
    el('div', { class: 'esqueleto', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
  ],
  listo: vistaResultado,
  'sin-permiso': () => vistaMensaje('lock', 'Falta tu permiso para esta pestaña',
    'Por privacidad, Centinel solo lee una página cuando se lo pides. Haz clic en su ícono en la barra del navegador.'),
  'no-analizable': () => vistaMensaje('file-x', 'Esto no se puede analizar',
    'El navegador no permite leer sus páginas internas, la tienda de extensiones, los archivos locales ni los PDF.'),
  error: (_, a) => vistaMensaje('circle-help', 'No se pudo completar el análisis',
    'Recarga la página y vuelve a intentarlo.', boton('Intentar de nuevo', 'refresh-cw', a.analizar)),
};

/** Reemplaza el contenido del panel. Devuelve el texto que conviene anunciar a un lector de pantalla. */
export function pintar(contenedor, estado, acciones) {
  const nombre = estado?.estado ?? 'inicial';
  const teniaFoco = contenedor.contains(document.activeElement);
  contenedor.replaceChildren(...[VISTAS[nombre](estado, acciones)].flat().filter(Boolean));
  contenedor.setAttribute('aria-busy', String(nombre === 'analizando'));
  const titulo = contenedor.querySelector('#veredicto-titulo');
  if (teniaFoco) titulo?.focus();
  if (nombre === 'listo') return `Análisis terminado: ${titulo.textContent}, ${estado.resultado.puntaje} de 100.`;
  return nombre === 'inicial' ? '' : titulo.textContent;
}
