// Preparación del texto de una página antes de buscar frases en él.
import { esqueleto, mezclaAlfabetos } from '../dominio.js';

/** Deja el texto comparable y deshace dos trampas: caracteres invisibles y letras de otro alfabeto. */
export const normalizar = (t) => t.replace(/\p{Cf}/gu, '')
  .replace(/\p{L}+/gu, (palabra) => (mezclaAlfabetos(palabra) ? esqueleto(palabra) : palabra))
  .toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim();
