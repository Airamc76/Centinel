# Fuentes de inteligencia de amenazas

Centinel no usa claves de API: una clave escrita en una extensión publicada la puede copiar cualquiera. Y nada sale del equipo si la persona no lo activa. Así se evaluó cada fuente el 4 de diciembre de 2026.

| Fuente | ¿Sirve sin clave? | Uso en Centinel | Motivo |
|---|---|---|---|
| Cloudflare, DNS con filtro de seguridad | Sí | Consulta opcional dentro del motor | Responde en menos de un segundo y permite pedidos desde una extensión |
| RDAP (rdap.org) | Sí, con límite | Consulta opcional: antigüedad del dominio | Estándar de los registros de dominios; no todos publican la fecha |
| crt.sh | Sí | No se usa | 4 de 5 consultas de prueba pasaron los 12 segundos sin responder |
| Quad9 | No respondió | No se usa | La prueba de su servicio por HTTPS no conectó |
| Phishing.Database | Sí | Lista opcional: phishing | Licencia MIT, descarga directa desde GitHub |
| HaGeZi Threat Intelligence (mini) | Sí | Lista opcional: amenazas | La que más aportó en la medición; licencia GPL-3.0, se descarga y no se redistribuye |
| URLhaus, vía malware-filter | Sí | Lista opcional: programas dañinos | Copia pública de URLhaus (CC0), actualizada dos veces al día |
| HaGeZi Fake | Sí | Lista opcional: estafas y tiendas falsas | GPL-3.0 |
| HaGeZi Pop-Up Ads | Sí | Lista opcional: aviso de publicidad, sin puntos | Marcó 46 de los 1.000 dominios más populares: son redes publicitarias |
| NoCoin | Sí | Lista opcional: minería de criptomonedas | Licencia MIT |
| CERT Polska, lista de advertencia | Sí | No se usa todavía | Sumaba 3,6 puntos en PhishTank, pero exige pedir un permiso más en Chrome |
| phishing-filter (malware-filter) | Sí | No se usa | Incluye datos de OpenPhish, cuyas condiciones no lo permiten |
| PhishTank | Descarga con cupo | Solo para medir y elegir marcas | Pide registrar una clave para descargas automáticas; el registro ha estado restringido |
| OpenPhish | Sí, lista comunitaria | Solo para medir | Sus condiciones no permiten usarlo en productos ni de forma automatizada |
| API y descargas de abuse.ch (URLhaus, ThreatFox) | No | Enlace de consulta manual; URLhaus llega por la copia pública | Desde el 21 de octubre de 2026 las descargas exigen Auth-Key |
| MalwareBazaar | No | No se usa | Exige clave y trabaja con archivos; Centinel no analiza archivos |
| urlscan.io | La búsqueda sí, con límite | Enlace de consulta manual | La búsqueda devuelve escaneos anteriores, no un veredicto; escanear una URL la haría salir del equipo |
| VirusTotal | Solo la web | Enlace de consulta manual | La API exige clave |
| AlienVault OTX | Respondió sin clave en una prueba | Enlace de consulta manual | Devuelve cientos de KB de reportes sin un veredicto, incluso para example.com |
| AbuseIPDB | Solo la web | Enlace de consulta manual, para direcciones IP | La API exige clave |
| Google Safe Browsing | Solo la web de transparencia | Enlace de consulta manual | La API exige clave |

## Consultas en línea
- Se activan en el panel y vienen apagadas.
- Cloudflare recibe el nombre completo del sitio; rdap.org, el dominio registrado, y reenvía la pregunta al registro que corresponda. Nunca la ruta, los parámetros ni el contenido, y sin cookies.
- Como en cualquier consulta de DNS, el dueño del dominio puede notar que alguien lo resolvió, pero no quién.
- No se pregunta por redes internas, direcciones IP, marcas conocidas ni dominios de confianza.
- Las respuestas del DNS se recuerdan una hora y las de RDAP un día; todo se borra al cerrar el navegador.
- Si un servicio no responde, el análisis sigue y el panel lo dice.

## Listas de amenazas
- Se activan en el panel y vienen apagadas.
- Se descargan enteras desde GitHub y GitLab: unos 5 MB comprimidos. En el equipo ocupan 5 MB.
- La comparación es local. Los pedidos no llevan cookies, ni referencia, ni nada de lo que la persona visita.
- Cada lista se renueva cuando tiene más de 12 horas (amenazas, programas dañinos y estafas), 24 (phishing y publicidad) o una semana (minería). Solo mientras se usa la extensión, sin tareas programadas. Si una falla, las demás siguen y se reintenta una hora después.
- Cada dominio se guarda como un número de 52 bits.
- Se comparan el dominio de la página y los de los terceros de los que carga scripts, marcos o pedidos. De cada tercero solo se lee el origen.
- No se marcan las marcas protegidas ni las plataformas compartidas de `ext/datos/excepciones-lista.json`: las listas incluyen algunas por una página puntual.

## Enlaces de consulta manual
Aparecen en "Investigar en otras fuentes". Entregan al servicio solo el nombre del sitio, sin ruta ni parámetros, y únicamente si la persona pulsa el enlace. No se ofrecen para direcciones o nombres de redes internas.
