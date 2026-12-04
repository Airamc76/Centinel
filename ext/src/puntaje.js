// Convierte señales en puntaje, nivel y confianza (sección 4 de la especificación).
import { REGLAS_PUNTAJE as R } from './pesos.js';

export const NIVELES = Object.freeze([
  { id: 'sin-senales', nombre: 'Sin señales', desde: 0 },
  { id: 'bajo', nombre: 'Bajo', desde: 10 },
  { id: 'medio', nombre: 'Medio', desde: 30 },
  { id: 'alto', nombre: 'Alto', desde: 55 },
  { id: 'critico', nombre: 'Crítico', desde: 80 },
]);

export const nivelDe = (puntaje) => NIVELES.findLast((n) => puntaje >= n.desde);

const IMITAN_UNA_MARCA = new Set(['marca-suplantada', 'typosquatting', 'homografo-idn']);

/**
 * Cada señal vuelve con su `aporte` real después de topes y rebajas. La suma de los aportes más el
 * `ajuste` por combinación es el puntaje, para que la interfaz muestre de dónde sale cada punto.
 *
 * contexto = { confiable: boolean, pideContrasena: boolean }
 */
export function puntuar(senales, { confiable = false, pideContrasena = false } = {}) {
  const usado = new Map();
  const usadoDebil = new Map();
  let total = 0;

  const conAporte = [...senales].sort((a, b) => b.peso - a.peso).map((s) => {
    const rebajada = confiable && s.categoria === 'pagina';
    let aporte = rebajada ? Math.round(s.peso * R.factorConfianza) : s.peso;
    const debil = s.peso <= R.pesoDebil;
    if (debil) aporte = Math.min(aporte, R.topeDebilesPorCategoria - (usadoDebil.get(s.categoria) ?? 0));
    aporte = Math.max(0, Math.min(aporte, R.topePorCategoria - (usado.get(s.categoria) ?? 0), 100 - total));
    if (debil) usadoDebil.set(s.categoria, (usadoDebil.get(s.categoria) ?? 0) + aporte);
    usado.set(s.categoria, (usado.get(s.categoria) ?? 0) + aporte);
    total += aporte;
    return { ...s, aporte };
  });

  const suplanta = !confiable && pideContrasena && senales.some((s) => IMITAN_UNA_MARCA.has(s.id));
  const ajuste = suplanta ? Math.max(0, R.minimoPorSuplantacion - total) : 0;
  const puntaje = total + ajuste;

  let confianza = 'baja';
  if (senales.some((s) => s.confianza === 'alta')) confianza = 'alta';
  else if (senales.some((s) => s.confianza === 'media')) confianza = 'media';

  return {
    puntaje,
    nivel: nivelDe(puntaje),
    confianza,
    ajuste: ajuste ? { puntos: ajuste, motivo: 'Pide tu contraseña mientras imita a una marca.' } : null,
    senales: conAporte,
  };
}
