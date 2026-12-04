// Informe de caso en Markdown y JSON. Todo lo que viene de la página o del correo se escribe como
// código y con los indicadores desarmados: pegarlo en un ticket no debe activar enlaces ni cargar nada.

import { accionesDelEquipo, consejoPara, pasosPorSenal } from './recomendaciones.js';
import { aLaVista, ETIQUETAS } from './vista.js';

/** "https://sitio.com/a@b" → "hxxps://sitio[.]com/a[@]b". */
export const desarmar = (texto) => String(texto)
  .replace(/http(s?):\/\//gi, 'hxxp$1://')
  .replace(/ftp:\/\//gi, 'fxp://')
  .replace(/@/g, '[@]')
  .replace(/(?<=[\p{L}\p{N}_-])\.(?=[\p{L}\p{N}_-])/gu, '[.]');

const seguro = (valor) => aLaVista(String(valor).replace(/\s+/g, ' '));
// Sin comillas invertidas ni barras verticales, nada puede salirse del bloque de código ni de la tabla.
const codigo = (valor) => `\`${String(valor).replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '?').replace(/`/g, "'").replace(/\|/g, '¦').slice(0, 1200) || 'sin dato'}\``;
// "[.]" y "[@]" quedan legibles; cualquier otro corchete se escapa para que no forme un enlace.
const plano = (valor) => seguro(valor).replace(/[\\`*_<>|#!]/g, '\\$&').replace(/\[(?!\.\]|@\])/g, '\\[');

/** Evidencia con la misma forma, pero con cada texto desarmado. */
function desarmada(valor) {
  if (Array.isArray(valor)) return valor.slice(0, 20).map(desarmada);
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, desarmada(v)]));
  return typeof valor === 'string' ? desarmar(seguro(valor)) : valor;
}

// En el Markdown cada dato lleva el mismo nombre que en el panel; el JSON conserva las claves.
const PROPIAS = {
  url: 'Dirección', asunto: 'Asunto', de: 'De', fecha: 'Fecha', autenticacion: 'Autenticación', adjuntos: 'Adjuntos',
  nombre: 'Nombre', tamano: 'Tamaño en bytes', sha256: 'SHA-256', direccion: 'Dirección', servidor: 'Lo comprobó',
};
const nombreDe = (clave) => PROPIAS[clave] ?? ETIQUETAS[clave] ?? clave;

const enLinea = (valor) => {
  if (Array.isArray(valor)) return valor.map(enLinea).join('; ');
  if (valor && typeof valor === 'object') return Object.entries(valor).map(([k, v]) => `${nombreDe(k)}: ${enLinea(v)}`).join(', ');
  return String(valor);
};

// Claves de la evidencia que contienen un indicador.
const CLAVES_IOC = new Set(['accion', 'destinoReal', 'src', 'archivo', 'dominio', 'dominios', 'host', 'url', 'dominioReal', 'responderA', 'direccion']);

function tipoDe(valor) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(valor)) return 'url';
  if (/^[^\s/]+@[^\s/]+$/.test(valor)) return 'correo';
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(valor)) return 'ip';
  return /^[^\s/]+\.[^\s/.]{2,}$/.test(valor) ? 'dominio' : null;
}

function indicadores(resultado) {
  const hallados = new Map();
  const anotar = (valor, tipo = tipoDe(valor)) => {
    if (tipo && valor && hallados.size < 60 && !hallados.has(valor)) hallados.set(valor, tipo);
  };
  const recorrer = (valor, clave) => {
    if (Array.isArray(valor)) valor.forEach((v) => recorrer(v, clave));
    else if (valor && typeof valor === 'object') Object.entries(valor).forEach(([k, v]) => recorrer(v, k));
    else if (typeof valor === 'string' && CLAVES_IOC.has(clave)) anotar(valor);
  };
  if (resultado.url) anotar(resultado.url);
  anotar(resultado.dominio);
  if (resultado.correo) {
    anotar(resultado.correo.de.direccion);
    anotar(resultado.correo.responderA.direccion);
  }
  // Los dominios de una marca imitada quedan fuera: son las víctimas, no los indicadores.
  resultado.senales.forEach((s) => recorrer(s.evidencia));
  resultado.correo?.enlaces.slice(0, 20).forEach((e) => anotar(e, 'url'));
  resultado.correo?.adjuntos.forEach((a) => anotar(a.sha256, 'sha256'));
  return [...hallados].map(([valor, tipo]) => ({ tipo, valor: tipo === 'sha256' ? valor : desarmar(seguro(valor)) }));
}

const TIPOS = { pagina: 'Página web', enlace: 'Enlace (sin abrirlo)', correo: 'Correo electrónico' };
const SOLIDEZ = { solida: 'evidencia sólida', moderada: 'evidencia moderada', debil: 'evidencia débil' };

function objetoDe(resultado) {
  if (!resultado.correo) return { url: desarmar(seguro(resultado.url)), dominio: desarmar(seguro(resultado.dominio)) };
  const { asunto, de, responderA, fecha, autenticacion, adjuntos } = resultado.correo;
  return {
    asunto: desarmar(seguro(asunto)),
    de: desarmar(seguro(`${de.nombre} <${de.direccion}>`.trim())),
    responderA: desarmar(seguro(responderA.direccion || 'no indica')),
    fecha: desarmar(seguro(fecha)),
    autenticacion: autenticacion ? desarmada(autenticacion) : 'sin datos',
    adjuntos: adjuntos.map((a) => ({ nombre: desarmar(seguro(a.nombre)), ...(a.sha256 ? { tamano: a.tamano, sha256: a.sha256 } : {}) })),
  };
}

function resumir(resultado, tipo) {
  const principales = resultado.senales.filter((s) => s.aporte > 0).slice(0, 3).map((s) => s.titulo);
  return [
    `${TIPOS[tipo]} de ${desarmar(seguro(resultado.dominio))}: riesgo ${resultado.nivel.nombre.toLowerCase()} (${resultado.puntaje} de 100).`,
    principales.length ? `Motivos principales: ${principales.map((t) => t.replace(/\.$/, '')).join('; ')}.` : 'No se detectaron señales de riesgo.',
    consejoPara(resultado.nivel.id, tipo),
  ];
}

const REPORTAR = [
  ['Google Safe Browsing', 'https://safebrowsing.google.com/safebrowsing/report_phish/'],
  ['Microsoft', 'https://www.microsoft.com/en-us/wdsi/support/report-unsafe-site-guest'],
];

/** Devuelve { nombre, markdown, json } listos para copiar o guardar. */
export function crearInforme(resultado, { tipo = 'pagina', fecha = new Date(), version = '' } = {}) {
  const datos = {
    herramienta: `Centinel ${version}`.trim(),
    generado: fecha.toISOString(),
    tipo,
    veredicto: { nivel: resultado.nivel.nombre, puntaje: resultado.puntaje, solidez: resultado.solidez },
    resumen: resumir(resultado, tipo),
    objeto: objetoDe(resultado),
    senales: resultado.senales.map((s) => ({
      id: s.id, titulo: seguro(s.titulo), puntos: s.aporte, peso: s.peso, solidez: s.solidez, attack: s.attack,
      evidencia: desarmada(s.evidencia),
    })),
    ioc: indicadores(resultado),
    acciones: {
      persona: [consejoPara(resultado.nivel.id, tipo), ...pasosPorSenal(resultado.senales)],
      equipo: accionesDelEquipo(resultado.nivel.id, tipo),
    },
    confiadoPorLaPersona: Boolean(resultado.confianza?.guardada),
  };

  const tecnicas = new Map();
  for (const s of datos.senales) for (const t of s.attack) tecnicas.set(t, [...(tecnicas.get(t) ?? []), s.titulo]);
  const objeto = Object.entries(datos.objeto).map(([k, v]) => `- **${nombreDe(k)}:** ${codigo(enLinea(v) || 'sin dato')}`);
  const lista = (items) => items.map((i) => `- ${plano(i)}`);

  const markdown = [
    '# Informe de caso · Centinel',
    '',
    `- **Generado:** ${datos.generado}`,
    `- **Tipo:** ${TIPOS[tipo]}`,
    `- **Veredicto:** riesgo ${resultado.nivel.nombre.toLowerCase()}, ${resultado.puntaje} de 100, ${SOLIDEZ[resultado.solidez]}`,
    ...(datos.confiadoPorLaPersona ? ['- **Nota:** la persona marcó este sitio como de confianza; las señales pesan menos.'] : []),
    '',
    '## Resumen',
    '',
    ...datos.resumen.map(plano),
    '',
    '## Objeto analizado',
    '',
    ...objeto,
    '',
    '## Señales',
    '',
    ...(datos.senales.length ? [
      '| Puntos | Señal | Evidencia | MITRE ATT&CK |',
      '|---|---|---|---|',
      ...datos.senales.map((s) => `| ${s.puntos} | ${plano(s.titulo)} | ${codigo(enLinea(s.evidencia))} | ${s.attack.join(', ') || '—'} |`),
    ] : ['No se detectaron señales.']),
    ...(datos.senales.some((s) => s.puntos < s.peso) ? ['', 'Algunas señales suman menos de su peso porque el puntaje tiene topes.'] : []),
    '',
    '## MITRE ATT&CK',
    '',
    ...(tecnicas.size ? [...tecnicas].map(([t, titulos]) => `- [${t}](https://attack.mitre.org/techniques/${t.replace('.', '/')}/): ${plano(titulos.join('; '))}`) : ['Sin técnicas asociadas.']),
    '',
    '## IOC y observables (desarmados)',
    '',
    '| Tipo | Valor |',
    '|---|---|',
    ...datos.ioc.map((i) => `| ${i.tipo} | ${codigo(i.valor)} |`),
    '',
    '## Acciones recomendadas',
    '',
    '### Para la persona afectada',
    '',
    ...lista(datos.acciones.persona),
    '',
    '### Para el equipo de seguridad',
    '',
    ...lista(datos.acciones.equipo),
    '',
    '## Dónde reportar',
    '',
    ...REPORTAR.map(([nombre, url]) => `- [${nombre}](${url})`),
    '',
    '## Alcance',
    '',
    'Estimación automática hecha en el equipo. No garantiza que algo sea seguro ni reemplaza la revisión de un analista. Revisa los datos personales antes de compartir este informe.',
    '',
  ].join('\n');

  const marca = datos.generado.slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const sitio = String(resultado.dominio).toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 50) || 'caso';
  return { nombre: `centinel-${sitio}-${marca}`, markdown, json: `${JSON.stringify(datos, null, 2)}\n` };
}
