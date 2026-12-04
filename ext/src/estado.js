// Lo que comparten el proceso de fondo y el panel.

/** El resultado de cada pestaña vive en chrome.storage.session: se borra al cerrar el navegador. */
export const claveDe = (idPestana) => `pestana:${idPestana}`;

export const ICONO_NORMAL = Object.freeze({ 16: '/icons/16.png', 32: '/icons/32.png' });

// Desde "Medio" el ícono cambia de forma, además de color: triángulo, escudo y octágono.
export const ICONOS_ALERTA = Object.freeze(Object.fromEntries(['medio', 'alto', 'critico']
  .map((nivel) => [nivel, Object.freeze({ 16: `/icons/alerta-${nivel}-16.png`, 32: `/icons/alerta-${nivel}-32.png` })])));

// El texto acompaña al color: el nivel nunca se comunica solo con un tono.
export const INSIGNIAS = Object.freeze({
  'sin-senales': { texto: '–', color: '#40585A' },
  'bajo': { texto: 'BAJO', color: '#1B5A8C' },
  'medio': { texto: 'MED', color: '#7C4F00' },
  'alto': { texto: 'ALTO', color: '#9E3F0A' },
  'critico': { texto: 'CRIT', color: '#981A30' },
});
