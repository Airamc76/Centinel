// Análisis automático: opcional y apagado por defecto. Solo funciona si la persona concede el permiso.
export const ORIGENES = Object.freeze(['http://*/*', 'https://*/*']);
export const CLAVE_AUTOMATICO = 'automatico';

export async function automaticoActivo() {
  const guardado = (await chrome.storage.local.get(CLAVE_AUTOMATICO))[CLAVE_AUTOMATICO];
  return guardado === true && chrome.permissions.contains({ origins: [...ORIGENES] });
}

/** Debe llamarse dentro del gesto de la persona: la petición del permiso va antes de cualquier espera. */
async function activar(origenes, clave) {
  const concedido = await chrome.permissions.request({ origins: [...origenes] });
  if (concedido) await chrome.storage.local.set({ [clave]: true });
  return concedido;
}

export const activarAutomatico = () => activar(ORIGENES, CLAVE_AUTOMATICO);

/** Apaga la función y devuelve el permiso. */
export async function desactivarAutomatico() {
  await chrome.storage.local.set({ [CLAVE_AUTOMATICO]: false });
  await chrome.permissions.remove({ origins: [...ORIGENES] }).catch(() => false);
}

// Revisar los correos al abrirlos pide permiso solo para la bandeja.
export const ORIGENES_CORREO = Object.freeze(['https://mail.google.com/*']);
export const CLAVE_CORREO = 'correoAutomatico';

export const esBandeja = (direccion) => /^https:\/\/mail\.google\.com\//i.test(direccion ?? '');

export async function correoAutomaticoActivo() {
  const guardado = (await chrome.storage.local.get(CLAVE_CORREO))[CLAVE_CORREO];
  return guardado === true && chrome.permissions.contains({ origins: [...ORIGENES_CORREO] });
}

export const activarCorreoAutomatico = () => activar(ORIGENES_CORREO, CLAVE_CORREO);

export async function desactivarCorreoAutomatico() {
  await chrome.storage.local.set({ [CLAVE_CORREO]: false });
  // El análisis de todas las páginas incluye la bandeja: ese permiso no se toca.
  if (!await automaticoActivo()) await chrome.permissions.remove({ origins: [...ORIGENES_CORREO] }).catch(() => false);
}
