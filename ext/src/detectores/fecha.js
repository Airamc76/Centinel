/** Fecha escrita en palabras, para la evidencia. */
export function fechaEnTexto(valor) {
  const fecha = new Date(valor || NaN);
  return Number.isNaN(fecha.getTime()) ? 'fecha desconocida'
    : fecha.toLocaleDateString('es-419', { day: 'numeric', month: 'long', year: 'numeric' });
}
