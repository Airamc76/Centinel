// Quién dice ser el remitente y desde dónde escribe.
import { detectarEnLista } from '../detectores/lista.js';
import { senal } from '../detectores/senal.js';
import { normalizar } from '../detectores/texto.js';
import { detectarURL } from '../detectores/url.js';
import { descomponerURL } from '../dominio.js';

const CORREO_GRATUITO = new Set(['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'proton.me', 'protonmail.com', 'live.com', 'icloud.com', 'aol.com', 'gmx.com', 'mail.com', 'yandex.com', 'zoho.com']);
// En marcas que también son palabras o nombres, hace falta que el nombre suene a un servicio.
const SERVICIO = /soporte|seguridad|equipo|cuenta|servicio|notificaci|aviso|alerta|banco|support|security|team|account|service|notification|billing|verif/;

export function dominioDeDireccion(direccion, datos) {
  const host = direccion.slice(direccion.lastIndexOf('@') + 1);
  if (!direccion.includes('@') || !host) return null;
  const u = descomponerURL(`http://${host}/`, datos.listaSufijos);
  return u ? { u, host: u.host, dominio: u.dominioRegistrado ?? u.host } : null;
}

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contiene = (texto, palabra) => new RegExp(`(^|[^a-z0-9])${escapar(palabra)}($|[^a-z0-9])`).test(texto);

function marcaQueDiceSer(nombre, datos) {
  const visto = normalizar(nombre);
  return datos.marcas.find((marca) => {
    if ((marca.textos ?? []).some((t) => contiene(visto, normalizar(t)))) return true;
    const propio = normalizar(marca.nombre);
    if (!contiene(visto, propio)) return false;
    return !marca.comunes?.length || visto === propio || SERVICIO.test(visto);
  }) ?? null;
}

/** Señales sobre la dirección del remitente y la de respuesta. */
export function detectarRemitente(correo, datos, lista) {
  const remitente = dominioDeDireccion(correo.de.direccion, datos);
  if (!remitente) return [];
  const senales = [];
  const marca = marcaQueDiceSer(correo.de.nombre, datos);
  if (marca && !marca.dominios.includes(remitente.dominio)) {
    senales.push(senal('correo-remitente-suplanta-marca', {
      titulo: `Dice ser ${marca.nombre}, pero escribe desde otro dominio`,
      explicacion: `El nombre visible es de ${marca.nombre}, pero la dirección pertenece a "${remitente.dominio}". Es la forma más común de engañar con un correo.`,
      evidencia: { nombreVisible: correo.de.nombre, direccion: correo.de.direccion, oficial: marca.dominios[0] },
      confianza: 'alta',
      attack: ['T1656', 'T1566'],
      categoria: 'remitente',
    }));
  }
  const otra = /[a-z0-9._%+-]{1,64}@([a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,8})/i.exec(correo.de.nombre);
  const mostrada = otra && dominioDeDireccion(otra[0].toLowerCase(), datos);
  if (mostrada && mostrada.dominio !== remitente.dominio) {
    senales.push(senal('correo-nombre-con-otra-direccion', {
      titulo: 'El nombre del remitente muestra una dirección distinta de la real',
      explicacion: 'Muchos programas solo muestran el nombre. Aquí el nombre imita una dirección y la verdadera es otra.',
      evidencia: { nombreVisible: correo.de.nombre, direccion: correo.de.direccion },
      confianza: 'alta',
      attack: ['T1656', 'T1036'],
      categoria: 'remitente',
    }));
  }
  const respuesta = dominioDeDireccion(correo.responderA.direccion, datos);
  if (respuesta && respuesta.dominio !== remitente.dominio) {
    const gratuito = CORREO_GRATUITO.has(respuesta.dominio);
    senales.push(senal('correo-responder-a-otro-dominio', {
      titulo: 'Si respondes, tu mensaje va a otro dominio',
      explicacion: gratuito
        ? 'La respuesta va a un correo gratuito distinto del remitente. Es habitual en fraudes de pagos y facturas.'
        : 'La dirección de respuesta no es la del remitente. También lo hacen algunos envíos masivos legítimos.',
      evidencia: { direccion: correo.de.direccion, responderA: correo.responderA.direccion },
      confianza: gratuito ? 'media' : 'baja',
      attack: ['T1656'],
      categoria: 'remitente',
    }));
  }
  const url = `http://${remitente.host}/`;
  for (const s of [...detectarURL(url, datos), ...detectarEnLista(url, datos, lista)]) {
    senales.push({ ...s, titulo: `Remitente: ${s.titulo.charAt(0).toLowerCase()}${s.titulo.slice(1)}`, evidencia: { donde: 'dirección del remitente', ...s.evidencia } });
  }
  return senales;
}
