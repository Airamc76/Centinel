// Datos que conviene conocer pero no indican por sí solos un ataque: no suman puntos.

import { descomponerURL } from '../dominio.js';

function grabacion(pagina, datos) {
  const dominios = new Set();
  for (const { url } of [...pagina.recursos, ...pagina.marcos.map((m) => ({ url: m.src }))]) {
    const u = descomponerURL(url, datos.listaSufijos);
    const hallado = u && datos.grabacion.find((d) => u.host === d || u.host.endsWith(`.${d}`));
    if (hallado) dominios.add(hallado);
  }
  return [...dominios];
}

/** `publicidad` = hallazgos de revisarRecursos. Devuelve [{ id, titulo, texto, dominios }]. */
export function detectarAvisos(pagina, datos, publicidad) {
  return [
    {
      id: 'grabacion-de-sesion',
      titulo: 'Puede grabar lo que haces en la página',
      texto: 'Usa herramientas que registran clics, desplazamiento y a veces lo que escribes. Muchos sitios legítimos las usan.',
      dominios: grabacion(pagina, datos),
    },
    {
      id: 'publicidad-emergente',
      titulo: 'Carga redes de publicidad intrusiva',
      texto: 'Una lista pública los asocia a ventanas emergentes, desde molestas hasta engañosas. Es común en sitios que viven de la publicidad.',
      dominios: publicidad.slice(0, 8).map((h) => h.dominio),
    },
  ].filter((a) => a.dominios.length > 0);
}
