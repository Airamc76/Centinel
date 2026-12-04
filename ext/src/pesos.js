// Aporte de cada señal al puntaje. Todo cambio se registra en docs/DECISIONES.md con las métricas.
export const PESOS = Object.freeze({
  'typosquatting': 30,
  'homografo-idn': 30,
  'dominio-internacional': 5,
  'combosquatting': 25,
  'marca-en-subdominio': 25,
  'tld-riesgo': 5,
  'ip-como-host': 15,
  'arroba-en-url': 20,
  'acortador': 5,
  'redirecciones-encadenadas': 10,
  'texto-vs-destino': 25,
});
