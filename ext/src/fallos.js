// Interpreta los errores de Chrome al intentar leer una pestaña.

/** La pestaña se cerró o la página se reemplazó mientras se analizaba: no es un fallo. */
export const seFue = (error) => /no tab with id|tab was closed|frame with id \d+ was removed/i.test(error.message);

export function motivoDelFallo(error, url) {
  if (/gallery|chrome:\/\/|chrome-extension|error page|cannot be scripted/i.test(error.message)) return 'no-analizable';
  if (/cannot access|permission/i.test(error.message)) return url ? 'no-analizable' : 'sin-permiso';
  return 'error';
}
