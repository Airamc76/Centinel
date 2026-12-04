# Fuentes de inteligencia de amenazas

Centinel no usa claves de API: una clave escrita en una extensión publicada la puede copiar cualquiera. Y nada sale del equipo si la persona no lo activa. Así se evaluó cada fuente el 4 de diciembre de 2026.

| Fuente | ¿Sirve sin clave? | Uso en Centinel | Motivo |
|---|---|---|---|
| Cloudflare, DNS con filtro de seguridad | Sí | Consulta opcional dentro del motor | Responde en menos de un segundo y permite pedidos desde una extensión |
| RDAP (rdap.org) | Sí, con límite | Consulta opcional: antigüedad del dominio | Estándar de los registros de dominios; no todos publican la fecha |
| crt.sh | Sí | No se usa | 4 de 5 consultas de prueba pasaron los 12 segundos sin responder |
| Quad9 | No respondió | No se usa | La prueba de su servicio por HTTPS no conectó |
| Phishing.Database | Sí | Lista opcional dentro del motor | Licencia MIT, descarga directa desde GitHub |
| PhishTank | Descarga con cupo | Solo para medir y elegir marcas | Pide registrar una clave para descargas automáticas; el registro ha estado restringido |
| OpenPhish | Sí, lista comunitaria | Solo para medir | Sus condiciones no permiten usarlo en productos ni de forma automatizada |
| URLhaus y ThreatFox | No | Enlace de consulta manual | Desde el 21 de octubre de 2026 las descargas exigen Auth-Key |
| MalwareBazaar | No | No se usa | Exige clave y trabaja con archivos; Centinel no analiza archivos |
| urlscan.io | Consulta web | Enlace de consulta manual | Enviar una URL para escanearla la haría salir del equipo |
| VirusTotal | Solo la web | Enlace de consulta manual | La API exige clave |
| AlienVault OTX | Solo la web | Enlace de consulta manual | La API exige clave |
| AbuseIPDB | Solo la web | Enlace de consulta manual, para direcciones IP | La API exige clave |
| Google Safe Browsing | Solo la web de transparencia | Enlace de consulta manual | La API exige clave |

## Consultas en línea
- Se activan en el panel y vienen apagadas.
- Cloudflare recibe el nombre completo del sitio; rdap.org, el dominio registrado, y reenvía la pregunta al registro que corresponda. Nunca la ruta, los parámetros ni el contenido, y sin cookies.
- Como en cualquier consulta de DNS, el dueño del dominio puede notar que alguien lo resolvió, pero no quién.
- No se pregunta por redes internas, direcciones IP, marcas conocidas ni dominios de confianza.
- Las respuestas se recuerdan hasta cerrar el navegador, como máximo un día.
- Si un servicio no responde, el análisis sigue y el panel lo dice.

## Lista de phishing
- Se activa en el panel y viene apagada.
- Se descarga la lista completa de dominios activos (unos 11 MB, 3,7 MB comprimida) como máximo una vez al día, y solo cuando se usa. En el equipo ocupa 3 MB.
- La comparación es local. El pedido no lleva cookies, ni referencia, ni nada de lo que la persona visita.
- Cada dominio se guarda como un número de 52 bits.
- No se marcan las marcas protegidas ni las plataformas compartidas de `ext/datos/excepciones-lista.json`: la lista incluye algunas por una página puntual.

## Enlaces de consulta manual
Aparecen en "Investigar en otras fuentes". Entregan al servicio solo el nombre del sitio, sin ruta ni parámetros, y únicamente si la persona pulsa el enlace. No se ofrecen para direcciones o nombres de redes internas.
