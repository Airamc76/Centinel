// Lee lo que el servidor que recibió el correo anotó sobre SPF, DKIM y DMARC. No lo vuelve a comprobar.
import { senal } from '../detectores/senal.js';

const FALLA = new Set(['fail', 'softfail', 'permerror']);

/** Deja fuera comentarios y textos entre comillas: ahí se repiten datos que elige quien envía. */
function sinDatosDelRemitente(texto) {
  let salida = '';
  let comentario = 0;
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '\\' && (comillas || comentario)) i++;
    else if (comillas) comillas = c !== '"';
    else if (c === '(') comentario++;
    else if (c === ')' && comentario) comentario--;
    else if (comentario) continue;
    else if (c === '"') {
      comillas = true;
      salida += ' ';
    } else salida += c;
  }
  return salida;
}

/** { servidor, spf, dkim, dmarc } con el resultado de cada uno, o null si no hay ninguno. */
export function leerAutenticacion(cabecera) {
  const tramos = sinDatosDelRemitente(cabecera.slice(0, 4000)).toLowerCase().split(';');
  const resultados = {};
  for (const tramo of tramos) {
    // Cada resultado va al principio de su tramo; lo que sigue son sus datos.
    const [, metodo, valor] = /^\s*(spf|dkim|dmarc)\s*=\s*([a-z]+)/.exec(tramo) ?? [];
    // Con varias firmas DKIM alcanza con que una sea válida.
    if (metodo && (!resultados[metodo] || (metodo === 'dkim' && valor === 'pass'))) resultados[metodo] = valor;
  }
  if (Object.keys(resultados).length === 0) return null;
  const nombre = tramos[0].includes('=') ? '' : tramos[0].trim().split(/\s/)[0];
  return { servidor: nombre.slice(0, 100) || 'sin identificar', ...resultados };
}

export function detectarAutenticacion(a) {
  if (!a) return [];
  const evidencia = { servidor: a.servidor, spf: a.spf ?? 'sin dato', dkim: a.dkim ?? 'sin dato', dmarc: a.dmarc ?? 'sin dato' };
  if (FALLA.has(a.dmarc)) {
    return [senal('correo-dmarc-falla', {
      titulo: 'El correo no superó DMARC',
      explicacion: 'El servidor que lo recibió no pudo confirmar que venga del dominio que dice. Puede ser un remitente falsificado, aunque algunos reenvíos también lo provocan.',
      evidencia,
      confianza: 'media',
      attack: ['T1566', 'T1656'],
      categoria: 'autenticacion',
    })];
  }
  // Si DMARC pasó, una falla suelta de SPF o DKIM no cambia quién lo envió.
  if (a.dmarc === 'pass' || (!FALLA.has(a.spf) && !FALLA.has(a.dkim))) return [];
  return [senal('correo-spf-dkim-falla', {
    titulo: 'El correo no superó SPF o DKIM',
    explicacion: 'Una de las comprobaciones del remitente falló. Por sí sola no prueba una falsificación.',
    evidencia,
    confianza: 'baja',
    attack: ['T1566'],
    categoria: 'autenticacion',
  })];
}
