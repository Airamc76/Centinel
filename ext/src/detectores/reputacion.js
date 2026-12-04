// Convierte lo que respondieron los servicios en línea en señales. No consulta nada.
//
// `consulta` = resultado de consultar() o nada, si las consultas están apagadas.

import { fechaEnTexto } from './fecha.js';
import { senal } from './senal.js';

const DIA = 24 * 60 * 60 * 1000;
export const DIAS_DOMINIO_NUEVO = 30;

export function detectarReputacion(consulta, ahora = Date.now()) {
  if (!consulta) return [];
  const senales = [];
  if (consulta.bloqueado) {
    senales.push(senal('bloqueado-por-dns', {
      titulo: 'Un DNS de seguridad bloquea este sitio',
      explicacion: 'El filtro de Cloudflare lo tiene clasificado como malicioso, por phishing o por programas dañinos.',
      evidencia: { host: consulta.host, servicio: 'Cloudflare, DNS con filtro de seguridad' },
      confianza: 'alta',
      attack: ['T1566.002'],
      categoria: 'reputacion',
    }));
  }
  const dias = Math.floor((ahora - Date.parse(consulta.creado)) / DIA);
  if (dias >= 0 && dias < DIAS_DOMINIO_NUEVO) {
    senales.push(senal('dominio-nuevo', {
      titulo: 'El dominio se registró hace muy poco',
      explicacion: 'Muchos engaños usan dominios recién creados. También lo son los sitios nuevos legítimos.',
      evidencia: {
        dominio: consulta.dominio,
        registrado: fechaEnTexto(consulta.creado),
        antiguedad: dias === 1 ? '1 día' : `${dias} días`,
      },
      confianza: 'media',
      attack: ['T1583.001'],
      categoria: 'dominio',
    }));
  }
  return senales;
}
