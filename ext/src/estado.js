// Lo que comparten el proceso de fondo y el panel.

/** El resultado de cada pestaña vive en chrome.storage.session: se borra al cerrar el navegador. */
export const claveDe = (idPestana) => `pestana:${idPestana}`;

// El texto acompaña al color: el nivel nunca se comunica solo con un tono.
export const INSIGNIAS = Object.freeze({
  'sin-senales': { texto: '–', color: '#40585A' },
  'bajo': { texto: 'BAJO', color: '#1B5A8C' },
  'medio': { texto: 'MED', color: '#7C4F00' },
  'alto': { texto: 'ALTO', color: '#9E3F0A' },
  'critico': { texto: 'CRIT', color: '#981A30' },
});
