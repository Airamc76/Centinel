# Centinel

> Extensión de Chrome contra el phishing y otros riesgos de la web que explica por qué algo es peligroso, señal por señal y con su técnica de MITRE ATT&CK.

**Estado:** en desarrollo (v0.1). Ya se puede instalar desde el código y analiza páginas y enlaces. Todavía no está en la Chrome Web Store.

## Instalación
Requiere Chrome 116 o superior.

1. Descarga o clona este repositorio.
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta `ext/`.

## Uso
- **Una página:** haz clic en el ícono de Centinel. Se abre el panel lateral con el veredicto y el ícono muestra el nivel.
- **Un enlace:** clic derecho sobre él y **Analizar enlace con Centinel**. No se abre.
- **Advertencia automática (opcional):** en el panel, activa **Analizar cada página al abrirla** y acepta el permiso de Chrome. Desde "Medio", el ícono cambia a un triángulo, un escudo o un octágono sin que hagas clic.
- **Listas de amenazas (opcional):** activa **Comparar con listas públicas de amenazas**. Se descargan listas de phishing, programas dañinos, estafas, anuncios emergentes y minería, y se comparan en tu equipo: la página y también los terceros de los que carga código.
- **Consultas en línea (opcional):** activa **Consultar servicios en línea** para preguntar al DNS de seguridad de Cloudflare y a RDAP. Es lo que más mejora la detección; envía el nombre del sitio analizado.
- **Investigar:** cada resultado ofrece enlaces a VirusTotal, urlscan.io, URLhaus, ThreatFox, AlienVault OTX y Google Safe Browsing (o AbuseIPDB si es una IP). Solo reciben el nombre del sitio, y solo si pulsas.

### Probarlo sin riesgo
`npm run practica` sirve en tu equipo, en http://localhost:4200/, un acceso sospechoso, una falsa verificación que pide pegar un comando, una falsa alerta de virus y una página sin señales. Solo imitan el texto del engaño.

## Qué funciona hoy

| Parte | Estado |
|---|---|
| Análisis de direcciones y dominios | Listo |
| Análisis del contenido de una página | Listo |
| Puntaje, nivel y solidez de la evidencia | Listo |
| Panel lateral, insignia y menú contextual | Listo |
| Advertencia automática en el ícono (opcional) | Listo |
| Listas públicas de amenazas (opcional) y enlaces de investigación | Listo |
| Trampas para instalar programas dañinos, minería y avisos de publicidad y rastreo | Listo |
| DNS de seguridad y antigüedad del dominio (opcional) | Listo |
| Lista propia de dominios de confianza | Pendiente |
| Correos de Gmail | Pendiente (v0.2) |
| Informe tipo SOC con IOC | Pendiente (v0.3) |

## Cómo funciona

```
clic en el ícono o página recién abierta → extraer-pagina.js → validación → detectores de URL, de página, de engaños, de listas y de reputación → puntaje → panel lateral
```

Todo corre en el navegador. Lo que llega desde la página se trata como no confiable: se lee sin ejecutar su código y se valida campo por campo.

## Detectores

| Señal | Qué detecta | Peso | ATT&CK |
|---|---|---|---|
| formulario-credenciales-externo | La contraseña se envía a otro dominio o sin cifrar | 35 | T1566.002, T1056.003 |
| typosquatting | Dominio que imita a una marca con cambios mínimos | 30 | T1583.001 |
| homografo-idn | Letras de otro alfabeto que parecen latinas | 30 | T1583.001, T1036 |
| marca-suplantada | Se presenta como una marca ajena y pide datos | 30 | T1656, T1036 |
| combosquatting | Marca combinada con otras palabras en el dominio | 25 | T1583.001, T1036 |
| marca-en-subdominio | Marca fuera del dominio real | 25 | T1036 |
| texto-vs-destino | El enlace muestra un dominio y lleva a otro | 25 | T1566.002 |
| formulario-credenciales-http | Pide contraseña sin HTTPS | 25 | T1566.002 |
| descarga-automatica | Descarga de archivos ejecutables | 25 | T1204.002 |
| arroba-en-url | `@` para disfrazar el destino | 20 | T1036 |
| pide-datos-sensibles | Tarjeta, CVV, token o frase semilla | 20 | T1056.003 |
| ip-como-host | IP en lugar de dominio | 15 | T1583 |
| redirecciones-encadenadas | Muchos saltos entre dominios (falta conectarla) | 10 | T1608.005 |
| favicon-ajeno | Ícono tomado de una marca | 10 | T1036 |
| codigo-ofuscado | Código disfrazado | 10 | T1027 |
| iframe-invisible | Contenido oculto de un tercero | 10 | T1189 |
| urgencia-presion | Amenazas o prisa | 8 | T1566 |
| acortador | Enlace acortado | 5 | T1608.005 |
| bloqueado-por-dns | El DNS de seguridad de Cloudflare lo bloquea (opcional) | 60 | T1566.002 |
| pegar-comando | Pide abrir una ventana del sistema y pegar un comando ("ClickFix") | 55 | T1204.004 |
| en-lista-de-malware | El dominio figura en URLhaus como distribuidor de programas dañinos (opcional) | 55 | T1608.001, T1189 |
| en-lista-de-phishing | El dominio figura en Phishing.Database (opcional) | 55 | T1566.002 |
| en-lista-de-amenazas | El dominio figura en HaGeZi Threat Intelligence (opcional) | 45 | T1566.002, T1189 |
| en-lista-de-estafas | El dominio figura como estafa o tienda falsa (opcional) | 40 | T1583.001, T1656 |
| recurso-de-amenaza | Carga código de un dominio que figura en esas listas (opcional) | 35 | T1189 |
| falsa-alerta-de-virus | Anuncia una infección y apura a llamar o a no cerrar | 35 | T1566.004, T1204 |
| cebo-de-notificaciones | Pide pulsar "Permitir" para continuar o verificar | 30 | T1204 |
| minero-de-criptomonedas | Usa el equipo para minar | 30 | T1496.001 |
| falsa-actualizacion | Ofrece actualizar el navegador con un archivo | 25 | T1189, T1036 |
| dominio-nuevo | Registrado hace menos de 30 días, según RDAP (opcional) | 20 | T1583.001 |
| tld-riesgo | Terminación de dominio muy abusada | 5 | — |
| alojamiento-gratuito | Sitio en un servicio donde cualquiera publica | 5 | T1583.006 |
| dominio-internacional | Dominio con caracteres internacionales | 5 | — |
| clic-derecho-bloqueado | Bloqueo del clic derecho o de F12 | 5 | T1027 |

Aparte, sin sumar puntos, el panel avisa en **Publicidad y rastreo** si la página usa herramientas que graban la sesión o carga redes de anuncios intrusivos (esto último, con las listas activadas).

**Niveles:** 0–9 Sin señales · 10–29 Bajo · 30–54 Medio · 55–79 Alto · 80–100 Crítico. "Sin señales" no significa que un sitio sea seguro.

**Evidencia sólida, moderada o débil:** indica qué tan firmes son los indicios que explican el puntaje. No dice cuánto se puede confiar en el sitio.

## Métricas

### Solo con la dirección, sin abrir la página
Medición del 4 de diciembre de 2026 con 5.000 URL de phishing y 5.000 dominios legítimos, en una muestra que no se usó para elegir reglas.

| Se considera alerta | Precisión | Exhaustividad (recall) | Falsos positivos | VP | FN | FP | VN |
|---|---|---|---|---|---|---|---|
| Bajo o más | 98,3 % | 8,2 % | 0,1 % | 412 | 4588 | 7 | 4993 |
| Medio o más | 99,0 % | 4,1 % | 0,0 % | 204 | 4796 | 2 | 4998 |

**Cómo leerlo:** cuando la dirección alerta, casi siempre acierta, pero **la mayoría del phishing no se delata por la dirección**. Usa sitios comprometidos, nombres al azar o alojamientos gratuitos. Para eso está el análisis del contenido.

- Phishing: [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (MIT), lista de enlaces activos.
- Legítimos: los 100.000 primeros dominios de [Tranco, lista 94LV2](https://tranco-list.eu/list/94LV2).
- Limitaciones: de los legítimos solo se prueba la portada, así que los falsos positivos en páginas interiores pueden ser mayores. La precisión supone la mezcla de la muestra, que no es la del tráfico real. Las listas pueden tener errores.

### Cuánto aportan las listas de amenazas
Medidas contra 15.749 sitios verificados de PhishTank (uno por dominio) y 20.000 dominios legítimos.

| Se considera alerta | Listas | Precisión | Exhaustividad | Falsos positivos | VP | FN | FP | VN |
|---|---|---|---|---|---|---|---|---|
| Bajo o más | Apagadas | 98,1 % | 6,3 % | 0,1 % | 989 | 14760 | 19 | 19981 |
| Bajo o más | Activadas | 97,6 % | 29,3 % | 0,6 % | 4611 | 11138 | 112 | 19888 |
| Medio o más | Apagadas | 99,4 % | 3,9 % | 0,0 % | 620 | 15129 | 4 | 19996 |
| Medio o más | Activadas | 97,8 % | 27,7 % | 0,5 % | 4365 | 11384 | 97 | 19903 |

- **Es optimista:** las listas pueden alimentarse de PhishTank, y parte de las marcas protegidas se eligió mirando sus casos.
- **Con phishing muy reciente aportan poco:** sobre 296 sitios de la lista comunitaria de [OpenPhish](https://openphish.com) la detección pasa de 3,4 % a 4,7 %.
- **Falsas alarmas:** entre las marcadas hay dominios que parecen realmente peligrosos y otros que son plataformas legítimas. Tras revisarlas se exceptuaron 14 plataformas compartidas (antes eran 126 en lugar de 112), así que esa cifra es algo favorable.
- No se midió la detección de programas dañinos: usar URLhaus para medirse contra URLhaus no diría nada.

### Cuánto aportan las consultas en línea
| Muestra | Casos | Solo reglas | Con las listas | Con las listas y el DNS de seguridad |
|---|---|---|---|---|
| [OpenPhish](https://openphish.com), phishing muy reciente | 296 | 3,4 % | 4,7 % | **86,8 %** |
| PhishTank | 600 | 5,8 % | 30,3 % | **74,7 %** |
| Tranco, dominios legítimos (falsas alarmas) | 1.000 | 0,1 % | 0,8 % | 0,9 % |

- El DNS de seguridad bloquea phishing **y** programas dañinos. Algunas alarmas en dominios de Tranco pueden ser realmente peligrosas; no se verificaron una por una.
- Cloudflare puede nutrirse de estas mismas fuentes: con un engaño que nadie haya visto todavía, el resultado será menor.
- La antigüedad del dominio no está incluida en estas cifras, porque RDAP limita las consultas seguidas.
- Se repite con `npm run listas` y `npm run medir:linea`.

### Con el contenido de la página
- **Sitios legítimos reales:** de 46 páginas abiertas con las listas activadas (accesos, bancos, diarios con mucha publicidad, descargas), 41 quedaron "Sin señales" y 5 "Bajo" por descargas oficiales o marcos ocultos. Ninguna alerta vino de las listas ni de los detectores de programas dañinos.
- **Páginas de ejemplo propias:** 11 de phishing simulado y 11 legítimas dan el resultado esperado. Sirven para evitar regresiones; no miden la precisión frente a ataques reales.
- **Sin medir:** la detección del contenido sobre ataques reales, incluidas las trampas de programas dañinos. No se visitan sitios maliciosos; esos detectores se prueban con textos de ejemplo.

## Limitaciones conocidas
- No ve formularios que envían los datos solo por JavaScript ni contenido dentro de marcos de otros dominios.
- No es un antivirus: no analiza archivos descargados ni programas instalados en el equipo, así que no detecta adware o spyware que ya estén en él.
- Las frases de engaño se reconocen en español y en inglés.
- Las marcas protegidas son una lista corta. Una marca que no está no se reconoce.
- Las listas públicas pueden tener errores, y los sitios nuevos todavía no figuran.
- El texto dentro de imágenes no se analiza.
- Sin la advertencia automática, después de pasar a otro sitio hay que volver a hacer clic en el ícono.
- La advertencia automática no bloquea: aparece alrededor de un segundo después de que la página termina de cargar y no revisa los cambios posteriores. Para eso está **Analizar de nuevo**.
- El panel todavía no se probó con un lector de pantalla.

## Privacidad y permisos
El análisis ocurre en tu navegador y, con las opciones apagadas, no sale nada. Las listas se descargan de GitHub y GitLab sin enviar nada de lo que visitas. Solo las consultas en línea envían el nombre del sitio analizado. Solo lee una pestaña cuando se lo pides, salvo que actives la advertencia automática, que viene apagada. Cada permiso está justificado en [docs/PERMISOS.md](docs/PERMISOS.md). Ninguna función pide cuenta, clave ni servicio de pago.

## Consumo
La advertencia automática solo revisa la pestaña que estás mirando, una vez que terminó de cargar, y no repite el trabajo si ya tiene el resultado. No deja nada ejecutándose dentro de la página. En un equipo de escritorio, leer y analizar una página de prueba de 300 bloques toma unos 13 ms, y una de 8.000 bloques, unos 40 ms.

Con las listas activadas se descargan unos 5 MB comprimidos, que en el equipo ocupan 5 MB (unas 630.000 entradas). Comparar una página con 250 terceros toma unos 5 ms. Cada lista se renueva cada 12 o 24 horas (la de minería, cada semana), solo mientras se usa la extensión; **Actualizar ahora** fuerza la descarga.

## Pruebas
Con Node.js 22 o superior:

```bash
npm test                          # unitarias, sin instalar nada
npm install
npx playwright install chromium
npm run test:navegador            # análisis y extensión instalada en Chromium, con la red simulada
npm run vista                     # panel en cualquier estado: http://localhost:4173/?estado=critico
```

Para repetir la medición, deja `phishing.txt` y `legitimas.csv` en `datos/feeds-descargados/`, ejecuta `npm run listas` y luego `npm run medir -- 2 5000`. Solo lee texto: no visita ninguna dirección.

## Documentación
- [Especificación](docs/ESPECIFICACION.md)
- [Decisiones](docs/DECISIONES.md)
- [Permisos y privacidad](docs/PERMISOS.md)
- [Fuentes de inteligencia de amenazas](docs/FUENTES.md)
- [Recursos de terceros](ATRIBUCIONES.md)

Autor: Airam Crespo · Licencia: MIT
