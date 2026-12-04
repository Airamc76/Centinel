// Convierte señales en puntaje, nivel y solidez de la evidencia (sección 4 de la especificación).
import { REGLAS_PUNTAJE as R } from './pesos.js';

export const NIVELES = Object.freeze([
  { id: 'sin-senales', nombre: 'Sin señales', desde: 0 },
  { id: 'bajo', nombre: 'Bajo', desde: 10 },
  { id: 'medio', nombre: 'Medio', desde: 30 },
  { id: 'alto', nombre: 'Alto', desde: 55 },
  { id: 'critico', nombre: 'Crítico', desde: 80 },
]);

export const nivelDe = (puntaje) => NIVELES.findLast((n) => puntaje >= n.desde);

const IMITAN_UNA_MARCA = new Set(['marca-suplantada', 'typosquatting', 'homografo-idn', 'correo-remitente-suplanta-marca']);

const SOLIDEZ = Object.freeze({ alta: 'solida', media: 'moderada', baja: 'debil' });

/**
 * Qué tan firme es la evidencia, según de dónde salen los puntos: es "sólida" o "moderada" solo si
 * las señales de ese grado o mejor explican al menos la mitad de lo que suman las señales.
 */
function solidezDe(senales, total) {
  const explican = (...grados) => total > 0
    && 2 * senales.reduce((t, s) => t + (grados.includes(s.solidez) ? s.aporte : 0), 0) >= total;
  if (explican('solida')) return 'solida';
  return explican('solida', 'moderada') ? 'moderada' : 'debil';
}

/**
 * Cada señal vuelve con su `aporte` real después de topes y rebajas. La suma de los aportes más el
 * `ajuste` por combinación es el puntaje, para que la interfaz muestre de dónde sale cada punto.
 *
 * contexto = { confiable: boolean, elegida: boolean, pideContrasena: boolean }
 *
 * `confiable`: dominio de una marca conocida, se rebaja el contenido. `elegida`: la persona confió en el
 * sitio, se rebaja todo salvo las trampas activas, porque un sitio de confianza puede estar comprometido.
 */
export function puntuar(senales, { confiable = false, elegida = false, pideContrasena = false } = {}) {
  const usado = new Map();
  const usadoDebil = new Map();
  let total = 0;

  const conAporte = [...senales].sort((a, b) => b.peso - a.peso).map((s) => {
    const rebajada = elegida ? s.categoria !== 'engano' : confiable && s.categoria === 'pagina';
    let aporte = rebajada ? Math.round(s.peso * R.factorConfianza) : s.peso;
    const debil = s.peso <= R.pesoDebil;
    if (debil) aporte = Math.min(aporte, R.topeDebilesPorCategoria - (usadoDebil.get(s.categoria) ?? 0));
    aporte = Math.max(0, Math.min(aporte, R.topePorCategoria - (usado.get(s.categoria) ?? 0), 100 - total));
    if (debil) usadoDebil.set(s.categoria, (usadoDebil.get(s.categoria) ?? 0) + aporte);
    usado.set(s.categoria, (usado.get(s.categoria) ?? 0) + aporte);
    total += aporte;
    // En un dominio de confianza, lo mismo suele ser legítimo: la evidencia se considera débil.
    return { ...s, aporte, solidez: rebajada ? 'debil' : SOLIDEZ[s.confianza] };
  });

  const suplanta = !confiable && !elegida && pideContrasena && senales.some((s) => IMITAN_UNA_MARCA.has(s.id));
  const ajuste = suplanta ? Math.max(0, R.minimoPorSuplantacion - total) : 0;
  const puntaje = total + ajuste;

  return {
    puntaje,
    nivel: nivelDe(puntaje),
    solidez: solidezDe(conAporte, total),
    ajuste: ajuste ? { puntos: ajuste, motivo: 'Pide tu contraseña mientras imita a una marca.' } : null,
    senales: conAporte,
  };
}
