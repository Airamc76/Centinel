// Dibuja el panel a partir del estado. No usa APIs de la extensión y todo lo que viene de una página
// entra como texto, nunca como HTML.
import { ICONOS } from './iconos.js';
import { enlacesDeInvestigacion } from './investigar.js';
import { consejoPara, pasosPorSenal } from './recomendaciones.js';

const SVG = 'http://www.w3.org/2000/svg';

function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [nombre, valor] of Object.entries(atributos)) {
    if (valor !== null && valor !== undefined) nodo.setAttribute(nombre, valor);
  }
  nodo.append(...hijos.flat(Infinity).filter((h) => h !== null && h !== undefined));
  return nodo;
}

export function icono(nombre, clase = '') {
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
  'sin-senales': { icono: 'shield', titulo: 'Sin señales de riesgo' },
  'bajo': { icono: 'info', titulo: 'Riesgo bajo' },
  'medio': { icono: 'triangle-alert', titulo: 'Riesgo medio' },
  'alto': { icono: 'shield-alert', titulo: 'Riesgo alto' },
  'critico': { icono: 'octagon-x', titulo: 'Riesgo crítico' },
};

export const ETIQUETAS = {
  accion: 'Se envía a', dominioPagina: 'Dominio de la página', url: 'Dirección', host: 'Nombre completo',
  seVeComo: 'Se ve como', marca: 'Marca', dominio: 'Dominio', imita: 'Imita a', tecnica: 'Técnica',
  oficial: 'Dominio oficial', dominioReal: 'Dominio real', textoUsado: 'Texto usado', ip: 'IP',
  antesDeLaArroba: 'Antes de la @', destinoReal: 'Destino real', textoVisible: 'Texto visible',
  cantidad: 'Enlaces afectados', ejemplos: 'Ejemplos', saltos: 'Saltos', cadena: 'Recorrido',
  campos: 'Campos pedidos', apareceEn: 'Aparece en', texto: 'Coincidencia', pideContrasena: 'Pide contraseña',
  icono: 'Ícono', frases: 'Frases', fragmento: 'Fragmento', src: 'Origen', archivo: 'Archivo', servicio: 'Servicio',
  listaDescargada: 'Lista descargada el', tambienEn: 'También en', dominios: 'Dominios', instrucciones: 'Instrucciones',
  registrado: 'Registrado el', antiguedad: 'Antigüedad',
  donde: 'Dónde', servidor: 'Lo comprobó', spf: 'SPF', dkim: 'DKIM', dmarc: 'DMARC', nombreVisible: 'Nombre visible',
  direccion: 'Dirección del remitente', responderA: 'Responder a', archivos: 'Archivos', destino: 'Destino',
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
  const gira = nombreIcono === 'refresh-cw' ? 'gira' : '';
  const nodo = el('button', { type: 'button', class: `boton ${clase}` }, icono(nombreIcono, gira), el('span', {}, texto));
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
function seccionAvisos(avisos, esCorreo) {
  if (!avisos?.length) return null;
  return el('section', { class: 'avisos', 'aria-labelledby': 'avisos-titulo' },
    el('h3', { id: 'avisos-titulo' }, esCorreo ? 'Para tener en cuenta' : 'Publicidad y rastreo'),
    el('p', { class: 'nota-topes' }, 'No suma puntos al riesgo.'),
    el('ul', {}, avisos.map((a) => el('li', {},
      el('h4', {}, a.titulo),
      el('p', {}, a.texto),
      a.dominios.length ? el('p', { class: 'dominio' }, aLaVista(a.dominios.join(', '))) : null))));
}

/** Aviso de que el sitio está marcado como de confianza, con la forma de deshacerlo. */
function notaDeConfianza(nombre, acciones, estado) {
  if (!nombre) return null;
  return el('section', { class: 'confianza', 'aria-labelledby': 'confianza-titulo' },
    el('h3', { id: 'confianza-titulo' }, icono('shield-check'), 'Sitio de confianza'),
    el('p', {}, 'Marcaste ', el('strong', {}, aLaVista(nombre)), '. Sus señales pesan menos, salvo las trampas activas, y no se compara con listas ni se consulta en línea.'),
    boton('Dejar de confiar', 'trash-2', () => acciones.dejarDeConfiar(nombre, estado), 'secundario'));
}

/** Ofrece confiar en el sitio. Con riesgo alto pide una segunda confirmación. */
function ofrecerConfianza(estado, acciones) {
  const { resultado } = estado;
  const nombre = resultado.confianza?.ofrecida;
  if (!nombre || resultado.senales.length === 0) return null;
  const caja = el('div', { class: 'ofrecer' });
  const confiar = () => acciones.confiar(nombre, estado);
  const inicial = () => boton('Confiar en este sitio', 'shield-check', () => {
    if (!['alto', 'critico'].includes(resultado.nivel.id)) {
      confiar();
      return;
    }
    const cancelar = boton('Cancelar', 'arrow-left', () => {
      const otra = inicial();
      caja.replaceChildren(otra);
      otra.focus();
    }, 'secundario');
    caja.replaceChildren(el('div', { class: 'confirmar', role: 'group', 'aria-labelledby': 'confirmar-texto' },
      el('p', { id: 'confirmar-texto' }, 'Este resultado es de riesgo alto. Si el sitio es un engaño, dejarás de ver la advertencia en ', el('strong', {}, aLaVista(nombre)), '.'),
      cancelar,
      boton('Sí, confiar', 'shield-check', confiar, 'secundario')));
    cancelar.focus();
  }, 'secundario');
  caja.append(inicial());
  return caja;
}

function seccionInforme(estado, acciones) {
  const mensaje = el('p', { class: 'meta', role: 'status' });
  const accion = (texto, nombreIcono, formato, clase) => boton(texto, nombreIcono, async () => {
    mensaje.textContent = await acciones.informe(formato, estado);
  }, clase);
  return el('section', { class: 'informe', 'aria-labelledby': 'informe-titulo' },
    el('h3', { id: 'informe-titulo' }, 'Informe del caso'),
    el('p', { class: 'nota-topes' }, 'Veredicto, señales con su evidencia, MITRE ATT&CK, indicadores desarmados y acciones recomendadas.'),
    accion('Copiar informe', 'copy', 'copiar', 'primario'),
    el('div', { class: 'descargas' },
      accion('Markdown', 'download', 'markdown', 'secundario'),
      accion('JSON', 'download', 'json', 'secundario')),
    mensaje);
}

const RESULTADO_AUTENTICACION = { pass: 'superado', fail: 'falló', softfail: 'falló (leve)', permerror: 'error', temperror: 'error temporal', neutral: 'neutral' };
// "none" quiere decir algo distinto en cada método.
const SIN_COMPROBACION = { spf: 'sin registro', dkim: 'sin firma', dmarc: 'sin política' };
const resultadoDe = (metodo, valor) => (valor === 'none' ? SIN_COMPROBACION[metodo] : RESULTADO_AUTENTICACION[valor] ?? valor ?? 'sin dato');
const peso = (bytes) => (bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toLocaleString('es-419', { maximumFractionDigits: 1 })} KB`);

function datosDelCorreo({ origen, asunto, de, responderA, fecha, autenticacion, cantidadDeEnlaces, adjuntos }) {
  const filas = [
    ['Asunto', asunto || 'sin asunto'],
    ['De', `${de.nombre} <${de.direccion || 'sin dirección'}>`],
    ['Responder a', responderA.direccion],
    ['Fecha', fecha],
    // La vista normal de Gmail no los trae: el aviso de más abajo explica cómo verlos.
    ...(origen === 'bandeja' ? [] : ['spf', 'dkim', 'dmarc'].map((m) => [m.toUpperCase(), resultadoDe(m, autenticacion?.[m])])),
    ['Comprobado por', autenticacion ? `${autenticacion.servidor}, según el encabezado del mensaje` : ''],
    ['Enlaces', String(cantidadDeEnlaces)],
  ].filter(([, valor]) => valor);
  return el('section', { class: 'datos-correo', 'aria-labelledby': 'correo-datos-titulo' },
    el('h3', { id: 'correo-datos-titulo' }, 'Datos del correo'),
    el('dl', { class: 'evidencia' }, filas.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, aLaVista(v))])),
    adjuntos.length ? el('details', { class: 'senal adjuntos' },
      el('summary', {}, el('span', { class: 'senal-titulo' }, adjuntos.length === 1 ? '1 adjunto, sin abrir' : `${adjuntos.length} adjuntos, sin abrir`), icono('chevron-down', 'despliegue')),
      el('div', { class: 'detalle' }, el('dl', { class: 'evidencia' }, adjuntos.flatMap((a) => [
        el('dt', {}, a.tamano === null ? aLaVista(a.nombre) : `${aLaVista(a.nombre)} · ${peso(a.tamano)}`),
        el('dd', {}, a.sha256 ? `SHA-256: ${a.sha256}` : 'Sin huella: el adjunto no se descarga.'),
      ])))) : null);
}

/** El consejo según el nivel y, si hay señales que lo piden, pasos concretos. */
function seccionConsejo(resultado, tipo) {
  const pasos = pasosPorSenal(resultado.senales);
  return el('section', { class: 'consejo', 'aria-labelledby': 'consejo-titulo' },
    el('h3', { id: 'consejo-titulo' }, 'Qué hacer'),
    el('p', {}, consejoPara(resultado.nivel.id, tipo)),
    pasos.length ? el('ul', {}, pasos.map((p) => el('li', {}, p))) : null);
}

function notaEnLinea(enLinea) {
  if (!enLinea) return null;
  const frases = [
    enLinea.consultadas.length ? `En línea se consultó ${enLinea.consultadas.join(' y ')}.` : null,
    enLinea.fallidas.length ? `No respondió ${enLinea.fallidas.join(' ni ')}: ese control no se hizo.` : null,
  ].filter(Boolean);
  return el('p', { class: 'nota-ajuste' }, frases.join(' '));
}

const ORIGEN_DEL_CORREO = {
  archivo: 'Archivo analizado sin abrir enlaces ni adjuntos',
  pegado: 'Texto pegado, analizado sin abrir enlaces ni adjuntos',
  original: 'Mensaje original de Gmail, analizado sin abrir enlaces ni adjuntos',
  bandeja: 'Correo abierto en Gmail, analizado sin descargarlo',
};

function vistaResultado(estado, acciones) {
  const { resultado, tipo } = estado;
  const nivel = NIVELES[resultado.nivel.id];
  const esEnlace = tipo === 'enlace';
  const esCorreo = tipo === 'correo';
  const barra = barraDeEvidencia(resultado);
  const cantidad = resultado.senales.length;
  const solidez = resultado.puntaje ? SOLIDEZ[resultado.solidez] : null;
  const origen = esEnlace ? 'Enlace analizado sin abrirlo' : esCorreo ? ORIGEN_DEL_CORREO[resultado.correo.origen] : null;
  // Un correo que está en la pestaña se puede volver a leer; uno traído al panel, no.
  const enPestana = !esCorreo || ['bandeja', 'original'].includes(resultado.correo.origen);
  const objeto = esCorreo ? resultado.correo.de.direccion || resultado.dominio : esEnlace ? resultado.url : resultado.dominio;

  return [
    el('section', { class: 'veredicto', 'data-nivel': resultado.nivel.id, 'aria-labelledby': 'veredicto-titulo' },
      origen ? el('p', { class: 'origen' }, origen) : null,
      el('div', { class: 'veredicto-cabeza' },
        icono(nivel.icono, 'icono-nivel'),
        el('h2', { id: 'veredicto-titulo', tabindex: '-1' }, nivel.titulo)),
      el('p', { class: 'cifra' },
        el('strong', {}, String(resultado.puntaje)), ' de 100',
        solidez ? ` · ${solidez.resumen}` : null),
      solidez ? el('p', { class: 'nota-solidez' }, solidez.explicacion) : null,
      el('p', { class: 'dominio' }, aLaVista(objeto)),
      barra.nodo,
      notaEnLinea(resultado.enLinea),
      resultado.ajuste ? el('p', { class: 'nota-ajuste' }, `El tramo punteado suma ${resultado.ajuste.puntos} puntos: ${resultado.ajuste.motivo}`) : null),
    notaDeConfianza(resultado.confianza?.guardada, acciones, estado),
    seccionConsejo(resultado, tipo),
    esCorreo ? datosDelCorreo(resultado.correo) : null,
    cantidad ? el('section', { 'aria-labelledby': 'senales-titulo' },
      el('h3', { id: 'senales-titulo' }, cantidad === 1 ? '1 señal' : `${cantidad} señales`),
      resultado.senales.some((s) => s.aporte < s.peso)
        ? el('p', { class: 'nota-topes' }, resultado.confianza?.guardada
          ? 'Suman menos de su peso porque confiaste en el sitio o por los topes del puntaje.'
          : 'Algunas suman menos de su peso porque el puntaje tiene topes.') : null,
      el('ol', { class: 'senales' }, resultado.senales.map((s, i) => filaDeSenal(s, i, barra.resaltar)))) : null,
    seccionAvisos(resultado.avisos, esCorreo),
    seccionInforme(estado, acciones),
    seccionInvestigar(esCorreo ? { url: `http://${resultado.dominio}/` } : resultado),
    el('div', { class: 'acciones' },
      !enPestana ? boton('Volver a la pestaña', 'arrow-left', acciones.volver, 'secundario')
        : boton(esEnlace ? 'Analizar esta página' : 'Analizar de nuevo', 'refresh-cw', acciones.analizar, 'secundario'),
      ofrecerConfianza(estado, acciones)),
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
    'Haz clic en el ícono de Centinel en la barra del navegador para revisar esta pestaña o el correo que tengas abierto en Gmail. También puedes analizar un enlace con el clic derecho.',
    boton('Analizar esta pestaña', 'refresh-cw', a.analizar)),
  analizando: (e) => [
    vistaMensaje('shield', { enlace: 'Analizando el enlace…', correo: 'Analizando el correo…' }[e.tipo] ?? 'Analizando la página…', 'Esto tarda unos instantes.'),
    el('div', { class: 'esqueleto', 'aria-hidden': 'true' }, el('span'), el('span'), el('span')),
  ],
  listo: vistaResultado,
  'sin-correo': (_, a) => vistaMensaje('mail', 'No encontré un correo abierto',
    'Abre un mensaje en Gmail y vuelve a intentarlo. Si ya está abierto, usa "Mostrar original" en el menú del mensaje y haz clic en el ícono de Centinel.',
    boton('Intentar de nuevo', 'refresh-cw', a.analizar)),
  'correo-invalido': (e, a) => vistaMensaje('file-x', 'No se pudo leer el correo',
    {
      grande: 'Supera los 10 MB. Centinel analiza correos de hasta ese tamaño.',
      pegado: 'No parece el mensaje original. Copia todo desde la primera línea, incluidas las líneas del encabezado.',
    }[e.motivo] ?? 'No parece un correo en formato .eml.',
    boton('Volver a la pestaña', 'arrow-left', a.volver, 'secundario')),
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
