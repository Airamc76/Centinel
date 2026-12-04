// Analiza un correo en el equipo, venga de un archivo, de un texto pegado o de la bandeja abierta:
// no abre enlaces ni adjuntos y no envía nada.
import { detectarAutenticacion, leerAutenticacion } from './autenticacion.js';
import { leerCorreo, leerDireccion } from './eml.js';
import { leerHtml } from './html.js';
import { detectarAdjuntos } from './adjuntos.js';
import { detectarEnlaces, enlacesDe } from './enlaces.js';
import { detectarRemitente, dominioDeDireccion } from './remitente.js';
import { validarMensaje } from './validar.js';
import { detectarEnganos } from '../detectores/enganos.js';
import { urgencia } from '../detectores/pagina.js';
import { senal } from '../detectores/senal.js';
import { puntuar } from '../puntaje.js';

const esContrasena = (c) => c.tipo === 'password';

function formularioEnCorreo(pideContrasena, destino) {
  if (!pideContrasena) return [];
  return [senal('correo-formulario', {
    titulo: 'El correo pide tu contraseña dentro del mensaje',
    explicacion: 'Un servicio serio no pide contraseñas en un correo. Lo que escribas ahí lo recibe quien lo envió.',
    evidencia: { destino: destino ?? 'sin destino declarado' },
    confianza: 'alta',
    attack: ['T1566.002', 'T1056.003'],
    categoria: 'correo',
  })];
}

async function huellaDe(bytes) {
  const resumen = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Lo común a todos los orígenes: junta las señales de un mensaje ya leído. */
function veredicto(m, datos, lista) {
  const pagina = { titulo: m.asunto, encabezados: [], texto: m.texto, scripts: [], enlaces: m.enlaces };
  return {
    analizable: true,
    tipo: 'correo',
    url: null,
    dominio: dominioDeDireccion(m.de.direccion, datos)?.dominio ?? 'remitente desconocido',
    enLinea: null,
    avisos: m.autenticacion ? [] : [sinAutenticacion(m.origen)],
    correo: {
      origen: m.origen, asunto: m.asunto, de: m.de, responderA: m.responderA, fecha: m.fecha, autenticacion: m.autenticacion,
      enlaces: m.enlaces.slice(0, 50).map((e) => e.href), cantidadDeEnlaces: m.enlaces.length, adjuntos: m.adjuntos,
    },
    ...puntuar([
      ...detectarAutenticacion(m.autenticacion),
      ...detectarRemitente(m, datos, lista),
      ...detectarEnlaces(m.enlaces, datos, lista),
      ...detectarAdjuntos(m.adjuntos),
      ...formularioEnCorreo(m.pideContrasena, m.destino),
      ...urgencia(pagina, datos),
      ...detectarEnganos(pagina),
    ], { pideContrasena: m.pideContrasena }),
  };
}

const sinAutenticacion = (origen) => ({
  id: 'sin-autenticacion',
  titulo: 'No se pudo comprobar quién lo envió',
  texto: origen === 'bandeja'
    ? 'La vista normal de Gmail no trae los resultados de SPF, DKIM ni DMARC. Para revisarlos, abre "Mostrar original" en el menú del mensaje y haz clic en el ícono de Centinel.'
    : 'El mensaje no trae los resultados de SPF, DKIM ni DMARC. El remitente puede estar falsificado.',
  dominios: [],
});

/**
 * `bytes` = el mensaje completo; `origen` = 'archivo', 'pegado' u 'original' (Mostrar original).
 * Devuelve { analizable: false } si no es un correo.
 */
export async function analizarCorreo(bytes, datos, { lista = null, origen = 'archivo' } = {}) {
  const correo = leerCorreo(bytes);
  if (!correo) return { analizable: false };

  const html = leerHtml(correo.html);
  const campos = [...html.formularios.flatMap((f) => f.campos), ...html.camposSueltos];
  return veredicto({
    origen,
    asunto: correo.asunto,
    de: correo.de,
    responderA: correo.responderA,
    fecha: correo.fecha,
    autenticacion: leerAutenticacion(correo.resultadosDeAutenticacion),
    // Cada versión del mensaje tiene su cupo, para que una larga no deje a la otra sin revisar.
    texto: `${correo.texto.slice(0, 15000)} ${html.texto.slice(0, 15000)}`,
    enlaces: enlacesDe(correo.texto, html.enlaces),
    adjuntos: await Promise.all(correo.adjuntos.map(async (a) => ({
      nombre: a.nombre, tipo: a.tipo, tamano: a.bytes.length, sha256: await huellaDe(a.bytes),
    }))),
    pideContrasena: campos.some(esContrasena),
    destino: html.formularios.map((f) => f.accion).find(Boolean),
  }, datos, lista);
}

/** `crudo` = lo que leyó extraerCorreoAbierto() de la bandeja. De los adjuntos solo se conoce el nombre. */
export function analizarCorreoAbierto(crudo, datos, { lista = null } = {}) {
  const m = validarMensaje(crudo);
  if (!m) return { analizable: false };
  return veredicto({
    origen: 'bandeja',
    asunto: m.asunto,
    de: { nombre: m.de.nombre, direccion: leerDireccion(`<${m.de.direccion}>`).direccion },
    responderA: { nombre: '', direccion: '' },
    fecha: m.fecha,
    autenticacion: null,
    texto: m.texto.slice(0, 30000),
    enlaces: enlacesDe(m.texto, m.enlaces),
    adjuntos: m.adjuntos.map((nombre) => ({ nombre, tipo: '', tamano: null, sha256: null })),
    pideContrasena: m.pideContrasena,
  }, datos, lista);
}
