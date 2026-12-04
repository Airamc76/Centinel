// Forma común de una señal (ver la sección 3 de la especificación).
import { PESOS } from '../pesos.js';

export function senal(id, { titulo, explicacion, evidencia, confianza, attack, categoria }) {
  return { id, titulo, explicacion, evidencia, peso: PESOS[id], confianza, attack, categoria };
}
