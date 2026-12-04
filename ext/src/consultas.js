// Consultas a servicios públicos que no piden clave: opcionales y apagadas por defecto. De la dirección
// analizada solo salen nombres: el del sitio (DNS) y su dominio registrado (RDAP).
import { entradaDeConfianza } from './confianza.js';
import { descomponerURL } from './dominio.js';
import { esNombrePublico } from './investigar.js';
import { textoAcotado } from './red.js';

export const DNS_SEGURO = 'https://security.cloudflare-dns.com/dns-query';
export const RDAP = 'https://rdap.org/domain/';
export const CLAVE_CONSULTAS = 'consultas';
const ESPERA = 4000;
const HORA = 60 * 60 * 1000;
const MAXIMO_RESPUESTA = 1024 * 1024;
// Un bloqueo puede aparecer en cualquier momento; la fecha de registro no cambia.
export const VIGENCIA = { dns: HORA, rdap: 24 * HORA };

export const consultasActivas = async () => (await chrome.storage.local.get(CLAVE_CONSULTAS))[CLAVE_CONSULTAS] === true;
export const guardarConsultas = (activas) => chrome.storage.local.set({ [CLAVE_CONSULTAS]: activas });

/**
 * Qué se puede preguntar sobre una dirección. Nada para redes internas, direcciones IP, marcas
 * conocidas ni dominios de confianza: no hace falta y evita enviar nombres de más.
 */
export function nombresConsultables(direccion, datos, dominiosConfianza = []) {
  const u = descomponerURL(direccion, datos.listaSufijos);
  if (!u || u.esIP || !esNombrePublico(u.host)) return null;
  const registrado = u.dominioRegistrado;
  if (!registrado || entradaDeConfianza(u, dominiosConfianza)
    || datos.marcas.some((m) => m.dominios.includes(registrado))) return null;
  // La antigüedad de un servicio compartido no dice nada sobre quien publica en él.
  const compartido = u.alojamiento || datos.alojamientos.includes(registrado) || datos.acortadores.includes(registrado);
  return { host: u.host, dominio: compartido ? null : registrado };
}

// Las respuestas se recuerdan como máximo lo que dura su vigencia, y nunca tras cerrar el navegador.
async function recordar(clave, vigencia, preguntar) {
  const guardada = (await chrome.storage.session.get(clave))[clave];
  if (guardada && Date.now() - guardada.cuando < vigencia) return guardada.valor;
  const valor = await preguntar();
  await chrome.storage.session.set({ [clave]: { valor, cuando: Date.now() } });
  return valor;
}

const leerJson = async (respuesta) => JSON.parse(await textoAcotado(respuesta, MAXIMO_RESPUESTA));

const opciones = () => ({ credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(ESPERA) });

/** El DNS con filtro de Cloudflare responde 0.0.0.0 y lo marca como censurado si el nombre es malicioso. */
async function bloqueaElDns(host) {
  const respuesta = await fetch(`${DNS_SEGURO}?name=${encodeURIComponent(host)}&type=A`, {
    ...opciones(), headers: { accept: 'application/dns-json' },
  });
  if (!respuesta.ok) throw new Error(`DNS ${respuesta.status}`);
  const cuerpo = await leerJson(respuesta);
  return Array.isArray(cuerpo.Answer) && cuerpo.Answer.some((a) => a.data === '0.0.0.0')
    && /EDE\(1[5-7]\)/.test(String(cuerpo.Comment ?? ''));
}

/** Fecha de registro según RDAP, o null si el registro no la publica. */
async function fechaDeRegistro(dominio) {
  const respuesta = await fetch(`${RDAP}${encodeURIComponent(dominio)}`, opciones());
  if (respuesta.status === 404) return null;
  if (!respuesta.ok) throw new Error(`RDAP ${respuesta.status}`);
  const cuerpo = await leerJson(respuesta);
  const fecha = Array.isArray(cuerpo.events)
    ? cuerpo.events.find((e) => e?.eventAction === 'registration')?.eventDate : null;
  return typeof fecha === 'string' && !Number.isNaN(Date.parse(fecha)) ? fecha.slice(0, 40) : null;
}

/**
 * Devuelve null si no hay nada que preguntar. Un servicio que falla no detiene el análisis: queda
 * anotado en `fallidas` para que la persona sepa que ese control no se hizo.
 */
export async function consultar(direccion, datos, dominiosConfianza) {
  const nombres = nombresConsultables(direccion, datos, dominiosConfianza);
  if (!nombres) return null;
  const [dns, rdap] = await Promise.allSettled([
    recordar(`dns:${nombres.host}`, VIGENCIA.dns, () => bloqueaElDns(nombres.host)),
    nombres.dominio ? recordar(`rdap:${nombres.dominio}`, VIGENCIA.rdap, () => fechaDeRegistro(nombres.dominio)) : null,
  ]);
  return {
    ...nombres,
    bloqueado: dns.value === true,
    creado: rdap.value ?? null,
    fallidas: [dns.status === 'rejected' && 'el DNS de seguridad', rdap.status === 'rejected' && 'la antigüedad del dominio']
      .filter(Boolean),
  };
}
