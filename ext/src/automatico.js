// Análisis automático: opcional y apagado por defecto. Solo funciona si la persona concede el permiso.
export const ORIGENES = Object.freeze(['http://*/*', 'https://*/*']);
export const CLAVE_AUTOMATICO = 'automatico';

export async function automaticoActivo() {
  const guardado = (await chrome.storage.local.get(CLAVE_AUTOMATICO))[CLAVE_AUTOMATICO];
  return guardado === true && chrome.permissions.contains({ origins: [...ORIGENES] });
}

/** Debe llamarse dentro del gesto de la persona: la petición del permiso va antes de cualquier espera. */
export async function activarAutomatico() {
  const concedido = await chrome.permissions.request({ origins: [...ORIGENES] });
  if (concedido) await chrome.storage.local.set({ [CLAVE_AUTOMATICO]: true });
  return concedido;
}

/** Apaga la función y devuelve el permiso. */
export async function desactivarAutomatico() {
  await chrome.storage.local.set({ [CLAVE_AUTOMATICO]: false });
  await chrome.permissions.remove({ origins: [...ORIGENES] }).catch(() => false);
}
