// Juzga los adjuntos por su nombre. No los abre.
import { senal } from '../detectores/senal.js';

const EJECUTABLE = /\.(exe|scr|com|pif|cpl|msi|msix|bat|cmd|ps1|vbs|vbe|js|jse|wsf|wsh|hta|jar|lnk|iso|img|vhd|vhdx|reg|chm|appx|apk|one)$/i;
const MACROS = /\.(docm|dotm|xlsm|xlsb|xlam|xltm|pptm|potm|ppam)$/i;
const PAGINA = /\.(html?|shtml|xhtml|svg)$/i;
const COMPRIMIDO = /\.(zip|rar|7z|gz|tar|cab|ace)$/i;
const DOBLE = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|gif|txt|mp3|mp4)\s*\.[a-z0-9]{2,5}$/i;
// Caracteres que invierten la lectura del nombre.
const INVIERTE = /[\u202A-\u202E\u2066-\u2069]/;

const limpio = (nombre) => nombre.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/[. ]+$/, '');

const REGLAS = [
  ['correo-adjunto-disfrazado', (n) => INVIERTE.test(n) || (DOBLE.test(limpio(n)) && EJECUTABLE.test(limpio(n))), {
    titulo: 'Un adjunto disfraza su tipo', confianza: 'alta', attack: ['T1566.001', 'T1036.007'],
    explicacion: 'El nombre aparenta ser un documento o una imagen, pero al abrirlo ejecuta un programa.',
  }],
  ['correo-adjunto-ejecutable', (n) => EJECUTABLE.test(limpio(n)), {
    titulo: 'Trae un adjunto que puede ejecutar código', confianza: 'alta', attack: ['T1566.001', 'T1204.002'],
    explicacion: 'Abrirlo puede instalar un programa. Casi ningún envío legítimo adjunta este tipo de archivo.',
  }],
  ['correo-adjunto-con-macros', (n) => MACROS.test(limpio(n)), {
    titulo: 'Trae un documento con macros', confianza: 'media', attack: ['T1566.001', 'T1204.002'],
    explicacion: 'Las macros son programas dentro del documento. No habilites la edición ni el contenido.',
  }],
  ['correo-adjunto-html', (n) => PAGINA.test(limpio(n)), {
    titulo: 'Trae una página web como adjunto', confianza: 'media', attack: ['T1566.001', 'T1027.006'],
    explicacion: 'Se usa para mostrar un acceso falso o armar un archivo dañino esquivando los filtros.',
  }],
  ['correo-adjunto-comprimido', (n) => COMPRIMIDO.test(limpio(n)), {
    titulo: 'Trae un archivo comprimido', confianza: 'baja', attack: ['T1566.001'],
    explicacion: 'Centinel no mira dentro. Es común, pero también sirve para esconder programas.',
  }],
];

/** Cada adjunto cuenta en la primera regla que le corresponde. */
export function detectarAdjuntos(adjuntos) {
  const grupos = new Map();
  for (const adjunto of adjuntos) {
    const regla = REGLAS.find(([, aplica]) => aplica(adjunto.nombre));
    if (regla) grupos.set(regla, [...(grupos.get(regla) ?? []), adjunto.nombre]);
  }
  return REGLAS.filter((r) => grupos.has(r)).map((r) => senal(r[0], {
    ...r[2], evidencia: { archivos: grupos.get(r).slice(0, 5) }, categoria: 'adjunto',
  }));
}
