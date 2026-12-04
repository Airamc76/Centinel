// Qué hacer ante cada resultado: consejos para la persona y acciones para quien atiende el incidente.

const PERSONA = {
  'sin-senales': {
    pagina: 'No encontré señales, pero eso no garantiza que sea seguro. Si llegaste desde un mensaje inesperado, entra al servicio escribiendo su dirección.',
    enlace: 'Solo revisé la dirección, sin abrir la página, y muchos engaños no se notan ahí. Si no lo esperabas, no lo abras.',
    correo: 'No encontré señales, pero eso no garantiza que sea legítimo. Si pide algo inesperado, confírmalo por otro medio.',
  },
  'bajo': {
    pagina: 'Hay detalles que conviene mirar. Comprueba que la dirección sea la que esperabas antes de escribir datos.',
    enlace: 'Hay detalles que conviene mirar. Ábrelo solo si sabes quién lo envió y por qué.',
    correo: 'Hay detalles que conviene mirar. Antes de abrir enlaces o adjuntos, comprueba quién lo envió.',
  },
  'medio': {
    pagina: 'Desconfía. No escribas contraseñas ni datos de pago hasta confirmarlo por otro medio.',
    enlace: 'Desconfía. Antes de abrirlo, confirma por otro medio con quien lo envió.',
    correo: 'Desconfía. No abras enlaces ni adjuntos hasta confirmarlo con el remitente por otro medio.',
  },
  'alto': {
    pagina: 'No escribas ningún dato. Cierra la pestaña y entra al servicio desde su dirección oficial. Si ya escribiste tu contraseña, cámbiala ahora.',
    enlace: 'No abras este enlace. Si viene de un servicio que usas, entra desde su dirección oficial.',
    correo: 'No respondas ni abras enlaces o adjuntos. Avisa a tu equipo de seguridad y elimina el mensaje.',
  },
  'critico': {
    pagina: 'Cierra la pestaña sin escribir nada. Si ya escribiste una contraseña o datos de pago, cambia la contraseña y avisa a tu banco.',
    enlace: 'No abras este enlace y elimina el mensaje que lo trajo.',
    correo: 'No toques nada del mensaje. Repórtalo y elimínalo. Si ya abriste un adjunto o diste datos, pide ayuda ahora.',
  },
};

// Pasos propios de ciertas señales: aplican aunque el nivel general sea bajo.
const POR_SENAL = [
  [['pegar-comando'], 'Si ejecutaste el comando, desconecta el equipo de la red, pide que lo revisen y cambia tus contraseñas desde otro dispositivo.'],
  [['falsa-alerta-de-virus'], 'No llames al número que muestra ni instales nada. Si diste acceso remoto, desconecta el equipo.'],
  [['cebo-de-notificaciones'], 'Si ya pulsaste "Permitir", quita el permiso en chrome://settings/content/notifications.'],
  [['descarga-automatica', 'falsa-actualizacion', 'en-lista-de-malware'], 'No abras lo descargado. Bórralo y analiza el equipo con tu antivirus.'],
  [['correo-adjunto-disfrazado', 'correo-adjunto-ejecutable', 'correo-adjunto-con-macros', 'correo-adjunto-html'], 'No abras el adjunto. Si ya lo abriste, desconecta el equipo de la red y pide que lo revisen.'],
  [['correo-responder-a-otro-dominio'], 'No respondas desde el botón: escribe a una dirección que ya conozcas.'],
];

export const consejoPara = (nivel, tipo = 'pagina') => PERSONA[nivel][tipo] ?? PERSONA[nivel].pagina;

export function pasosPorSenal(senales) {
  const presentes = new Set(senales.filter((s) => s.aporte > 0).map((s) => s.id));
  return POR_SENAL.filter(([ids]) => ids.some((id) => presentes.has(id))).map(([, paso]) => paso);
}

const GRAVE = [
  'Bloquear los dominios, direcciones y huellas de la sección IOC en el proxy, el DNS, el correo y el antivirus.',
  'Buscar en los registros qué equipos o cuentas tuvieron contacto con esos indicadores.',
  'Si alguien entregó credenciales: restablecer la contraseña, cerrar las sesiones activas y revisar el doble factor.',
  'Escalar el caso y reportar el sitio o el mensaje a los proveedores.',
];

const EQUIPO = {
  'sin-senales': ['Sin acciones urgentes. Cerrar el caso si no hay otros indicios.'],
  'bajo': ['Confirmar con la persona de dónde llegó.', 'Documentar y cerrar si no aparecen otros indicios.'],
  'medio': [
    'Verificar los dominios en fuentes de inteligencia de amenazas.',
    'Buscar en los registros si alguien más tuvo contacto con ellos.',
    'Si se confirma, tratarlo como incidente de riesgo alto.',
  ],
  'alto': GRAVE,
  'critico': ['Tratar como incidente prioritario.', ...GRAVE],
};

export function accionesDelEquipo(nivel, tipo) {
  const correo = tipo === 'correo' && ['alto', 'critico', 'medio'].includes(nivel)
    ? ['Buscar el mismo remitente y asunto en todos los buzones y retirar el mensaje.'] : [];
  return [...correo, ...EQUIPO[nivel]];
}
