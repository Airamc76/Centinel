// Reutiliza los detectores de direcciones sobre cada enlace del correo, sin abrir ninguno.
import { detectarEnLista } from '../detectores/lista.js';
import { detectarTextoVsDestino, detectarURL } from '../detectores/url.js';

const MAXIMO = 200;
const WEB = /^https?:\/\//i;

/** Enlaces web del HTML y direcciones escritas en el texto plano, sin repetir. */
export function enlacesDe(texto, delHtml) {
  const vistos = new Map();
  const anotar = (crudo, visible) => {
    // El navegador ignora tabulaciones y saltos de línea dentro de una dirección.
    const href = crudo.replace(/[\t\n\r]/g, '');
    const clave = `${href} ${visible}`;
    if (WEB.test(href) && vistos.size < MAXIMO && !vistos.has(clave)) vistos.set(clave, { href: href.slice(0, 2048), texto: visible });
  };
  for (const e of delHtml) anotar(e.href, e.texto);
  const conocidos = new Set(delHtml.map((e) => e.href));
  for (const [href] of texto.matchAll(/https?:\/\/[^\s<>"')\]]{3,2000}/gi)) {
    const limpio = href.replace(/(?<![.,;:!?])[.,;:!?]+$/, '');
    if (!conocidos.has(limpio)) anotar(limpio, '');
  }
  return [...vistos.values()];
}

/** Una señal por tipo de problema, con la cantidad de enlaces afectados y hasta tres ejemplos. */
export function detectarEnlaces(enlaces, datos, lista) {
  const porId = new Map();
  for (const enlace of enlaces) {
    const halladas = [
      ...detectarURL(enlace.href, datos), ...detectarTextoVsDestino(enlace, datos), ...detectarEnLista(enlace.href, datos, lista),
    ];
    for (const s of halladas) {
      const grupo = porId.get(s.id) ?? { senal: s, ejemplos: [] };
      grupo.ejemplos.push({ destinoReal: enlace.href, ...(enlace.texto ? { textoVisible: enlace.texto } : {}) });
      porId.set(s.id, grupo);
    }
  }
  return [...porId.values()].map(({ senal, ejemplos }) => ({
    ...senal,
    titulo: `Enlaces: ${senal.titulo.charAt(0).toLowerCase()}${senal.titulo.slice(1)}`,
    evidencia: { cantidad: ejemplos.length, ejemplos: ejemplos.slice(0, 3) },
  }));
}
