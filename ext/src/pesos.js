// Aporte de cada señal al puntaje. Todo cambio se registra en docs/DECISIONES.md con las métricas.
export const PESOS = Object.freeze({
  // URL y dominio
  'typosquatting': 30,
  'homografo-idn': 30,
  'dominio-internacional': 5,
  'combosquatting': 25,
  'marca-en-subdominio': 25,
  'tld-riesgo': 5,
  'alojamiento-gratuito': 5,
  'ip-como-host': 15,
  'arroba-en-url': 20,
  'acortador': 5,
  'redirecciones-encadenadas': 10,
  'texto-vs-destino': 25,
  // Reputación (solo si la persona activa las listas)
  'en-lista-de-malware': 55,
  'en-lista-de-phishing': 55,
  'en-lista-de-amenazas': 45,
  'en-lista-de-estafas': 40,
  'recurso-de-amenaza': 35,
  // Programas dañinos y publicidad invasiva
  'pegar-comando': 55,
  'falsa-alerta-de-virus': 35,
  'cebo-de-notificaciones': 30,
  'minero-de-criptomonedas': 30,
  'falsa-actualizacion': 25,
  // Consultas en línea (solo si la persona las activa)
  'bloqueado-por-dns': 60,
  'dominio-nuevo': 20,
  // Contenido de la página
  'formulario-credenciales-externo': 35,
  'formulario-credenciales-http': 25,
  'marca-suplantada': 30,
  'favicon-ajeno': 10,
  'pide-datos-sensibles': 20,
  'urgencia-presion': 8,
  'codigo-ofuscado': 10,
  'clic-derecho-bloqueado': 5,
  'iframe-invisible': 10,
  'descarga-automatica': 25,
});

export const REGLAS_PUNTAJE = Object.freeze({
  // Una señal es débil hasta este peso.
  pesoDebil: 10,
  // Todas las débiles de una categoría juntas no pasan de aquí: quedan por debajo de una fuerte.
  topeDebilesPorCategoria: 20,
  topePorCategoria: 70,
  // En un dominio de confianza, las señales de contenido pesan esta fracción.
  factorConfianza: 0.25,
  // Pedir contraseña mientras se imita una marca lleva como mínimo a este puntaje ("Alto").
  minimoPorSuplantacion: 55,
});
