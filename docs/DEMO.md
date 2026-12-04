# Guion de demostración (60 a 90 segundos)

Todo con material propio: dominios de ejemplo y páginas que solo imitan el texto del engaño. Nunca se muestra phishing activo.

## Preparación
1. `npm run practica` y deja abierta http://localhost:4200/.
2. Carga `ext/` en Chrome y fija el ícono de Centinel.
3. Descarga desde la página de práctica los dos correos de ejemplo.

## Guion
| Tiempo | En pantalla | Qué se dice |
|---|---|---|
| 0:00 | Página de práctica de acceso falso | "Las alertas suelen decir 'peligroso' y nada más. Centinel explica por qué." |
| 0:08 | Clic en el ícono; se abre el panel | Veredicto, puntaje y barra de evidencia: cada tramo es una señal. |
| 0:20 | Desplegar una señal | Explicación, evidencia exacta y técnica de MITRE ATT&CK. |
| 0:32 | Panel → Analizar un correo → pegar el correo sospechoso | "No abre enlaces ni adjuntos." Señalar DMARC, el adjunto `factura.pdf.exe` y su SHA-256. |
| 0:52 | **Copiar informe** y pegarlo en un documento | Tabla de señales, indicadores desarmados y acciones para la persona y para el equipo. |
| 1:08 | Correo normal | "Sin señales de riesgo no significa seguro: lo dice así." |
| 1:18 | Opciones del panel | "Todo corre en el navegador, sin claves. Lo que sale está apagado por defecto." |

## Preguntas probables en una entrevista
- **¿Cuánto detecta?** Responder con las tablas del README y sus límites; no redondear a favor.
- **¿Por qué no usa IA ni una API de pago?** Una clave dentro de una extensión publicada se puede extraer, y el envío de contenido rompería la privacidad. Ver [DECISIONES.md](DECISIONES.md).
- **¿Qué fallos de seguridad tenía?** Ver [SEGURIDAD.md](SEGURIDAD.md): cada hallazgo tiene su prueba.
