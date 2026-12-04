// Sitios que la persona marcó como de confianza para corregir falsas alarmas. Se guardan en el equipo.

export const CLAVE_CONFIANZA = 'confianza';
const MAXIMO = 500;

const sinWww = (host) => host.replace(/^www\./, '');

/**
 * Qué nombre se guardaría al confiar en una dirección, o null si no corresponde ofrecerlo: las marcas
 * conocidas ya son de confianza, y en un acortador o en la portada de una plataforma compartida se
 * estaría confiando en lo que publique cualquiera.
 */
export function claveDeConfianza(u, datos) {
  if (!u) return null;
  const registrado = u.dominioRegistrado;
  const host = sinWww(u.host);
  if (registrado && datos.marcas.some((m) => m.dominios.includes(registrado))) return null;
  if (datos.acortadores.includes(host) || datos.acortadores.includes(registrado)) return null;
  if (!registrado || u.esIP) return u.host;
  if (!u.alojamiento && datos.alojamientos.includes(registrado)) return host === registrado ? null : host;
  return registrado;
}

/** La entrada guardada que cubre una dirección, o undefined. */
export const entradaDeConfianza = (u, propios) => (u
  ? [u.dominioRegistrado, u.host, sinWww(u.host)].find((nombre) => nombre && propios.includes(nombre))
  : undefined);

export async function dominiosDeConfianza() {
  const guardados = (await chrome.storage.local.get(CLAVE_CONFIANZA))[CLAVE_CONFIANZA];
  return Array.isArray(guardados) ? guardados.filter((d) => typeof d === 'string').slice(0, MAXIMO) : [];
}

export async function confiarEn(nombre) {
  const actuales = (await dominiosDeConfianza()).filter((d) => d !== nombre);
  await chrome.storage.local.set({ [CLAVE_CONFIANZA]: [nombre, ...actuales].slice(0, MAXIMO) });
}

export async function dejarDeConfiar(nombre) {
  await chrome.storage.local.set({ [CLAVE_CONFIANZA]: (await dominiosDeConfianza()).filter((d) => d !== nombre) });
}
