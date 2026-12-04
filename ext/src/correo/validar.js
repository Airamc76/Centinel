// Lo que llega desde la pestaña es no confiable: se reconstruye campo por campo, con tipos y topes.

const texto = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const lista = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f) : []);

/** Devuelve el mensaje con la forma esperada, o null si no hay nada que analizar. */
export function validarMensaje(crudo) {
  if (!crudo || typeof crudo !== 'object') return null;
  const mensaje = {
    asunto: texto(crudo.asunto, 300),
    de: { nombre: texto(crudo.de?.nombre, 200), direccion: texto(crudo.de?.direccion, 320) },
    fecha: texto(crudo.fecha, 100),
    texto: texto(crudo.texto, 200000),
    enlaces: lista(crudo.enlaces, 300, (e) => ({ texto: texto(e?.texto, 200), href: texto(e?.href, 2048) })),
    pideContrasena: crudo.pideContrasena === true,
    adjuntos: lista(crudo.adjuntos, 50, (a) => texto(a, 200)).filter(Boolean),
  };
  return mensaje.de.direccion || mensaje.texto ? mensaje : null;
}
