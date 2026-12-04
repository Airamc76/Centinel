# Política de privacidad de Centinel

Vigente desde el 4 de diciembre de 2026.

Centinel analiza páginas, enlaces y correos **dentro de tu navegador**. No tiene servidores propios, cuentas, publicidad ni estadísticas de uso, y su autor no recibe ningún dato.

## Qué lee
- La pestaña actual, cuando pulsas el ícono o usas el menú del clic derecho.
- Cada página que miras, solo si activas **Analizar cada página al abrirla**.
- El mensaje que tienes abierto en Gmail, cuando pulsas el ícono, o al abrirlo si activas **Revisar los correos de Gmail al abrirlos**. No recorre la bandeja.
- El texto que pegas o el archivo `.eml` que eliges.

## Qué se guarda en tu equipo
| Dato | Dónde | Hasta cuándo |
|---|---|---|
| Veredicto y evidencia de cada pestaña (direcciones, fragmentos; en un correo, remitente, asunto y nombres de adjuntos) | Memoria de sesión del navegador | Hasta cambiar de página, cerrar la pestaña o cerrar el navegador |
| Tus opciones y los sitios que marcaste como de confianza | Almacenamiento de la extensión | Hasta que los quites o desinstales |
| Listas de amenazas, si las activas | Base de datos de la extensión | Hasta que las desactives o desinstales |

El texto de los correos pegados o elegidos como archivo no se guarda. Los informes solo salen del panel cuando los copias o descargas.

## Qué sale de tu equipo
Con las opciones apagadas, nada.

| Opción | Qué se envía | A quién |
|---|---|---|
| Comparar con listas públicas de amenazas | Solo el pedido de descarga, sin cookies ni nada de lo que visitas | GitHub y GitLab |
| Consultar servicios en línea | El **nombre** del sitio analizado, sin ruta, parámetros ni contenido | Cloudflare (DNS de seguridad) y rdap.org, que redirige la pregunta al registro del dominio |
| Pulsar un enlace de **Investigar** o de MITRE ATT&CK | El nombre del sitio, o ninguno | El servicio cuyo enlace pulsas |

El contenido de las páginas y de los correos nunca se envía. Con los correos no se hacen consultas en línea.

Cada servicio externo aplica sus propias condiciones y, como cualquier servidor, ve la dirección IP del pedido.

## Qué no hace
No vende ni comparte datos, no abre los enlaces analizados, no abre adjuntos, no envía formularios y no ejecuta código descargado.

## Tus controles
Cada opción se apaga en el panel. Los permisos se pueden quitar desde `chrome://extensions`. Al desinstalar la extensión se borra todo lo que guardó.

## Contacto
Abre un issue en el repositorio del proyecto, sin incluir datos personales.
