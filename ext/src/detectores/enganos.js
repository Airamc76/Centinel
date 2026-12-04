// Trampas para instalar programas dañinos o publicidad invasiva. Funciones puras sobre la página
// validada. Los textos se comparan en minúsculas y sin tildes.

import { senal } from './senal.js';
import { normalizar } from './texto.js';

// Un artículo que explica estos engaños es largo; la trampa suele ser una pantalla con pocas palabras.
const TEXTO_CORTO = 8000;

const fragmentoDe = (texto, hallazgo) => texto.slice(Math.max(0, hallazgo.index - 40), hallazgo.index + hallazgo[0].length + 40);

const ABRIR_CONSOLA = /\b(win|windows)( key| button)?\s*\+\s*["']?r\b|⊞\s*\+\s*r\b|tecla (de )?windows\s*(\+|y|mas)\s*(la )?(tecla )?["']?r\b|\b(abre|abrir|abra|open|launch) (la |el )?(windows )?(powershell|terminal|command prompt|simbolo del sistema)\b/;
const PEGAR = /\b(ctrl|control)\s*\+\s*["']?v\b|\b(pega|pegue|pegar|paste) (el comando|el codigo|the command|the code)\b/;
const VERIFICACION = /no (soy|eres) un robot|not a robot|captcha|verificacion humana|human verification|verify (that )?(you are|you're) (a )?human|verifica(r)? que eres (un )?humano/;
const ARREGLO = /to (fix|solve) (this|the) (error|issue|problem)|para (solucionar|arreglar|corregir) (el|este) (error|problema)/;
const COPIA = /clipboard\.writeText|execCommand\s*\(\s*["']copy/;
const COMANDO = /powershell|mshta|cmd(\.exe)?\s*\/c|invoke-expression|\biex\s*\(|\biwr\s|curl[^"'\n]{0,200}\|\s*(ba)?sh\b/i;

function pegarComando(p, contenido) {
  const abrir = ABRIR_CONSOLA.exec(contenido);
  if (!abrir || !PEGAR.test(contenido)) return [];
  const script = p.scripts.find((s) => COPIA.test(s) && COMANDO.test(s));
  if (!VERIFICACION.test(contenido) && !(script && ARREGLO.test(contenido))) return [];
  if (!script && contenido.length > TEXTO_CORTO) return [];
  const comando = script && COMANDO.exec(script);
  return [senal('pegar-comando', {
    titulo: 'Te pide pegar un comando en tu computadora',
    explicacion: 'Ninguna verificación legítima pide abrir una ventana del sistema y pegar algo. Es una forma muy usada para instalar programas que roban datos. No lo hagas.',
    evidencia: {
      instrucciones: fragmentoDe(contenido, abrir),
      ...(comando ? { fragmento: script.slice(comando.index, comando.index + 120) } : {}),
    },
    confianza: script ? 'alta' : 'media',
    attack: ['T1204.004'],
    categoria: 'engano',
  })];
}

const INFECTADO = /\b(tu|su) (computadora|equipo|pc|ordenador|telefono|celular|iphone|dispositivo|sistema|windows) (esta|ha sido|se encuentra|fue) (infectad|bloquead|comprometid|hackead)\w*|\byour (computer|pc|device|iphone|system|windows)( is| has been| was)? (infected|locked|blocked|compromised)|(se (ha|han) detectado|detectamos) (un |\d+ )?(virus|troyanos?|spyware|malware)|\b(virus|trojan|spyware|malware)( alert| detected| detectado)|windows defender (security )?(alert|warning)|alerta de seguridad de (windows|microsoft|apple)/;
const PRESION = [
  /\b(llama|llame|llamar|comunicate|contacta|contacte|call|contact)\b[^.]{0,80}?\+?\d[\d ()-]{7,}\d/,
  /\b(no cierres?|no cierre|do not (close|shut ?down|restart)|don't close)\b[^.]{0,40}\b(pagina|ventana|equipo|computadora|page|window|computer)\b/,
  /\b(escanear|analizar|limpiar|scan|clean) (ahora|now)\b/,
];

function falsaAlerta(p, contenido) {
  if (contenido.length > TEXTO_CORTO) return [];
  const aviso = INFECTADO.exec(contenido);
  const presion = aviso && PRESION.map((r) => r.exec(contenido)).find(Boolean);
  if (!presion) return [];
  return [senal('falsa-alerta-de-virus', {
    titulo: 'Muestra una alerta de virus para asustarte',
    explicacion: 'Una página web no puede revisar tu equipo. Estas alertas buscan que llames a un falso soporte o instales algo. Cierra la pestaña.',
    evidencia: { frases: [aviso[0], presion[0]] },
    confianza: 'media',
    attack: ['T1566.004', 'T1204'],
    categoria: 'engano',
  })];
}

const CEBO = /\b(haz clic|haga clic|pulsa|pulse|presiona|presione|toca|toque|selecciona|click|tap|press|hit)( en| on)?( el boton| the button| the)? ["'“«]?(permitir|allow)["'”»]?( button| boton)? (para|to|if|si) (continuar|verificar|confirmar|ver|descargar|acceder|demostrar|reproducir|no eres|eres|continue|verify|confirm|watch|download|access|proceed|prove|play|you are)/;

function ceboDeNotificaciones(p, contenido) {
  const cebo = CEBO.exec(contenido);
  if (!cebo) return [];
  return [senal('cebo-de-notificaciones', {
    titulo: 'Te engaña para que permitas notificaciones',
    explicacion: 'Si pulsas "Permitir", el sitio podrá enviarte anuncios y alertas falsas aunque lo cierres. No hace falta para ver ni verificar nada.',
    evidencia: { fragmento: fragmentoDe(contenido, cebo) },
    confianza: 'media',
    attack: ['T1204'],
    categoria: 'engano',
  })];
}

const DESACTUALIZADO = /\b(tu|su) (version de )?(navegador|chrome|firefox|edge|flash( player)?)( esta)? (desactualizad|obsolet|antigu)\w*|(necesitas|debes|es necesario) actualizar (tu |el )?(navegador|flash|chrome)|\b(update|upgrade) (your )?(browser|chrome|firefox|flash player) (to|now|before)\b|\byour (version of )?(browser|chrome|flash player)\b[^.]{0,40}(out ?of ?date|outdated)/;
const INSTALADOR = /\.(exe|msi|scr|hta|bat|vbs|js|zip|rar|iso|apk|dmg|pkg)$/i;

function falsaActualizacion(p, contenido) {
  const aviso = DESACTUALIZADO.exec(contenido);
  if (!aviso) return [];
  const archivo = p.enlaces.map((a) => a.href).find((href) => INSTALADOR.test(href.split(/[?#]/)[0]));
  if (!archivo) return [];
  return [senal('falsa-actualizacion', {
    titulo: 'Ofrece una actualización desde la propia página',
    explicacion: 'Los navegadores se actualizan solos o desde su menú. Un archivo que ofrece otra página puede ser un programa dañino.',
    evidencia: { fragmento: fragmentoDe(contenido, aviso), archivo },
    confianza: 'media',
    attack: ['T1189', 'T1036'],
    categoria: 'engano',
  })];
}

const MINERO = /CoinHive\.(Anonymous|User|Token)|coinhive\.min\.js|new\s+CoinImp|CryptoLoot\.(Anonymous|User)|deepMiner\.(Anonymous|User)|stratum\+(tcp|ssl):\/\/|cryptonight/i;

function mineroEnLaPagina(p) {
  for (const script of p.scripts) {
    const hallazgo = MINERO.exec(script);
    if (!hallazgo) continue;
    return [senal('minero-de-criptomonedas', {
      titulo: 'Usa tu equipo para minar criptomonedas',
      explicacion: 'La página incluye un programa que consume tu procesador y tu batería para generar dinero para otra persona.',
      evidencia: { fragmento: script.slice(hallazgo.index, hallazgo.index + 120) },
      confianza: 'alta',
      attack: ['T1496.001'],
      categoria: 'engano',
    })];
  }
  return [];
}

export function detectarEnganos(p) {
  const contenido = normalizar(`${p.titulo} ${p.encabezados.join(' ')} ${p.texto}`);
  return [
    ...pegarComando(p, contenido),
    ...falsaAlerta(p, contenido),
    ...ceboDeNotificaciones(p, contenido),
    ...falsaActualizacion(p, contenido),
    ...mineroEnLaPagina(p),
  ];
}
