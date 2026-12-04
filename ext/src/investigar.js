// Enlaces para que la persona consulte un dominio en fuentes de inteligencia de amenazas. No piden
// clave y no se abren solos: cada servicio recibe el dominio únicamente si se pulsa su enlace.
import { esIPPrivada } from './dominio.js';

// Nombres que solo tienen sentido dentro de una red propia: no se ofrecen a terceros.
const INTERNOS = /(^|\.)(localhost|local|internal|intranet|lan|home\.arpa|test|example|invalid)$/;
const IPV4 = /^(\d{1,3}\.){3}\d{1,3}$/;

/** Un nombre o dirección que tiene sentido mencionar a un servicio externo. */
export const esNombrePublico = (host) => host.includes('.') && !host.startsWith('[') && !INTERNOS.test(host) && !esIPPrivada(host);

/** El nombre del sitio de una dirección, o null si no es válida. */
function hostDe(direccion) {
  try {
    return new URL(direccion).hostname.replace(/\.$/, '');
  } catch {
    return null;
  }
}

export function enlacesDeInvestigacion(direccion) {
  const host = hostDe(direccion);
  if (!host || !esNombrePublico(host)) return null;
  const ip = IPV4.test(host);
  const valor = encodeURIComponent(host);
  const enlaces = [
    ['VirusTotal', `https://www.virustotal.com/gui/${ip ? 'ip-address' : 'domain'}/${valor}`],
    ['urlscan.io', `https://urlscan.io/${ip ? 'ip' : 'domain'}/${valor}`],
    ['URLhaus', `https://urlhaus.abuse.ch/browse.php?search=${valor}`],
    ['ThreatFox', `https://threatfox.abuse.ch/browse.php?search=ioc%3A${valor}`],
    ['AlienVault OTX', `https://otx.alienvault.com/indicator/${ip ? 'ip' : 'domain'}/${valor}`],
    ip ? ['AbuseIPDB', `https://www.abuseipdb.com/check/${valor}`]
      : ['Google Safe Browsing', `https://transparencyreport.google.com/safe-browsing/search?url=${valor}`],
  ];
  return { host, enlaces: enlaces.map(([nombre, url]) => ({ nombre, url })) };
}
