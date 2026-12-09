<div align="center">

<img src="ext/icons/128.png" width="96" height="96" alt="Logo de Centinel: un escudo con una pupila">

# Centinel

**Extensión de Chrome contra el phishing que explica por qué algo es peligroso, señal por señal, como lo haría un analista de SOC.**

[![Pruebas](https://github.com/Airamc76/Centinel/actions/workflows/pruebas.yml/badge.svg)](https://github.com/Airamc76/Centinel/actions/workflows/pruebas.yml)
[![Versión](https://img.shields.io/github/v/release/Airamc76/Centinel?label=versi%C3%B3n&color=0A5A61)](https://github.com/Airamc76/Centinel/releases/latest)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-0A5A61)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-0A5A61)
![Sin claves de API](https://img.shields.io/badge/claves%20de%20API-ninguna-0A5A61)

[English](README.en.md) · [Privacidad](docs/PRIVACIDAD.md) · [Seguridad](docs/SEGURIDAD.md) · [Decisiones](docs/DECISIONES.md) · [Demo](docs/DEMO.md)

<img src="docs/img/panel.jpg" width="880" alt="Tres vistas del panel lateral: una página de acceso falsa en riesgo crítico con una señal desplegada, un correo analizado con sus recomendaciones, y la lista de señales con el botón para copiar el informe">

</div>

## Qué hace

- **Explica en lugar de solo bloquear.** Cada señal muestra sus puntos, la evidencia exacta y la técnica de MITRE ATT&CK.
- **Páginas, enlaces y correos.** Lee el mensaje abierto en Gmail sin descargarlo; revisa SPF, DKIM y DMARC del mensaje original.
- **Informe de caso en un clic.** Markdown para el ticket y JSON para herramientas, con los indicadores desarmados y acciones recomendadas según el nivel.
- **Privado por diseño.** Analiza en el navegador. Con las opciones apagadas no sale nada.
- **Sin claves, cuentas ni pagos.** Ninguna función depende de un servicio de pago.
- **Honesto.** Nunca dice que algo es seguro, y publica sus métricas y sus límites.

<div align="center">
<img src="docs/img/demo.gif" width="320" alt="Demostración: se pega un correo de ejemplo en el panel, aparece Riesgo crítico, se despliega una señal y se copia el informe">
</div>

## Instalación

Requiere Chrome 116 o superior. Todavía no está en la Chrome Web Store.

1. Descarga el `.zip` de la [última versión](https://github.com/Airamc76/Centinel/releases/latest) y descomprímelo (o clona este repositorio).
2. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
3. Pulsa **Cargar descomprimida** y elige la carpeta de la extensión (en el repositorio, `ext/`).

## Uso

| Quiero revisar | Cómo |
|---|---|
| Una página | Clic en el ícono de Centinel: se abre el panel lateral y el ícono muestra el nivel |
| Un enlace | Clic derecho → **Analizar enlace con Centinel**. No se abre |
| Un correo en Gmail | Abre el mensaje y haz clic en el ícono. No se descarga |
| Un correo, con SPF, DKIM y DMARC | En "Mostrar original" haz clic en el ícono, o copia el texto y pégalo en **Analizar un correo** |
| Un archivo `.eml` | Elígelo en el panel o arrástralo |
| Documentar el caso | **Copiar informe**, **Markdown** o **JSON** |
| Corregir una falsa alarma | **Confiar en este sitio**. Las trampas activas siguen avisando |

Opciones, todas apagadas al instalar:

- **Analizar cada página al abrirla.** El ícono advierte sin que hagas clic (cambia de forma desde "Medio").
- **Revisar los correos de Gmail al abrirlos.** Pide permiso solo para `mail.google.com`.
- **Comparar con listas públicas de amenazas.** Se descargan y se comparan en tu equipo.
- **Consultar servicios en línea.** DNS de seguridad de Cloudflare y antigüedad del dominio por RDAP. Es lo que más mejora la detección; envía el nombre del sitio.

### Probarlo sin riesgo
`npm run practica` sirve en tu equipo, en http://localhost:4200/, un acceso sospechoso, una falsa verificación que pide pegar un comando, una falsa alerta de virus, una página sin señales y dos correos de ejemplo. Solo imitan el texto del engaño.

## Ejemplo de informe

Fragmento del informe del correo de práctica:

```markdown
- **Veredicto:** riesgo crítico, 100 de 100, evidencia sólida

| Puntos | Señal | Evidencia | MITRE ATT&CK |
|---|---|---|---|
| 55 | Un adjunto disfraza su tipo | `Archivos: factura[.]pdf[.]exe` | T1566.001, T1036.007 |
| 35 | El correo no superó DMARC | `Lo comprobó: mx[.]example[.]org, SPF: fail, DKIM: none, DMARC: fail` | T1566, T1656 |

| Tipo | Valor |
|---|---|
| correo | `avisos[@]example[.]net` |
| url | `hxxp://example[.]net/ingreso` |
| sha256 | `48a529d97c044987f94c58665c5f76fec4bca64c70b2844c03e0d0982e8ae517` |
```

El informe completo suma resumen, matriz de técnicas, acciones para la persona y para el equipo, y dónde reportar.

## Cómo funciona

```mermaid
flowchart LR
  A[Clic, página nueva o correo] --> B[Lectura sin ejecutar nada]
  B --> C[Validación campo por campo]
  C --> D[Detectores puros: dirección, contenido, correo, engaños]
  L[(Listas locales, opcionales)] --> D
  Q[DNS y RDAP, opcionales] --> D
  D --> E[Puntaje, nivel y solidez]
  E --> F[Panel lateral e ícono]
  F --> G[Informe Markdown y JSON]
```

JavaScript plano, sin framework ni bundler y sin dependencias en ejecución. Los detectores son funciones puras que se prueban con Node, sin visitar ninguna dirección.

## Detectores

<details>
<summary><strong>Páginas y enlaces</strong> (señal, peso y técnica)</summary>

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
| favicon-ajeno | Ícono tomado de una marca | 10 | T1036 |
| codigo-ofuscado | Código disfrazado | 10 | T1027 |
| iframe-invisible | Contenido oculto de un tercero | 10 | T1189 |
| urgencia-presion | Amenazas o prisa | 8 | T1566 |
| acortador | Enlace acortado | 5 | T1608.005 |
| tld-riesgo | Terminación de dominio muy abusada | 5 | — |
| alojamiento-gratuito | Sitio en un servicio donde cualquiera publica | 5 | T1583.006 |
| dominio-internacional | Dominio con caracteres internacionales | 5 | — |
| clic-derecho-bloqueado | Bloqueo del clic derecho o de F12 | 5 | T1027 |

</details>

<details>
<summary><strong>Programas dañinos, listas y reputación</strong></summary>

| Señal | Qué detecta | Peso | ATT&CK |
|---|---|---|---|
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

Aparte, sin sumar puntos, el panel avisa si la página usa herramientas que graban la sesión o, con las listas activadas, redes de anuncios intrusivos.

</details>

<details>
<summary><strong>Correos</strong></summary>

| Señal | Qué detecta | Peso | ATT&CK |
|---|---|---|---|
| correo-adjunto-disfrazado | Doble extensión o caracteres que invierten el nombre | 55 | T1566.001, T1036.007 |
| correo-adjunto-ejecutable | Adjunto que puede ejecutar código | 45 | T1566.001, T1204.002 |
| correo-remitente-suplanta-marca | Dice ser una marca y escribe desde otro dominio | 35 | T1656, T1566 |
| correo-dmarc-falla | DMARC no superado | 35 | T1566, T1656 |
| correo-nombre-con-otra-direccion | El nombre visible muestra una dirección que no es la real | 30 | T1656, T1036 |
| correo-adjunto-con-macros | Documento con macros | 30 | T1566.001, T1204.002 |
| correo-formulario | Pide la contraseña dentro del mensaje | 25 | T1566.002, T1056.003 |
| correo-adjunto-html | Página web adjunta | 25 | T1566.001, T1027.006 |
| correo-spf-dkim-falla | SPF o DKIM no superados | 15 | T1566 |
| correo-responder-a-otro-dominio | La respuesta va a otro dominio | 15 | T1656 |
| correo-adjunto-comprimido | Archivo comprimido | 8 | T1566.001 |

Cada enlace y el remitente pasan además por los detectores de dirección.

</details>

**Niveles:** 0–9 Sin señales · 10–29 Bajo · 30–54 Medio · 55–79 Alto · 80–100 Crítico. "Sin señales" no significa que algo sea seguro.

**Evidencia sólida, moderada o débil:** indica qué tan firmes son los indicios que explican el puntaje.

## Métricas

### Solo con la dirección, sin abrir la página
5.000 URL de phishing y 5.000 dominios legítimos (semilla 7), en una muestra que no se usó para elegir reglas.

| Se considera alerta | Precisión | Exhaustividad (recall) | Falsos positivos | VP | FN | FP | VN |
|---|---|---|---|---|---|---|---|
| Bajo o más | 98,3 % | 8,2 % | 0,1 % | 412 | 4588 | 7 | 4993 |
| Medio o más | 99,0 % | 4,1 % | 0,0 % | 204 | 4796 | 2 | 4998 |

**Cómo leerlo:** cuando la dirección alerta, casi siempre acierta, pero **la mayoría del phishing no se delata por la dirección**. Para eso están el análisis del contenido, las listas y el DNS.

- Phishing: [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (MIT). Legítimos: los 100.000 primeros dominios de [Tranco, lista 94LV2](https://tranco-list.eu/list/94LV2).
- De los legítimos solo se prueba la portada, así que las falsas alarmas en páginas interiores pueden ser más. La precisión depende de la mezcla de la muestra.

### Cuánto aportan las listas de amenazas
15.749 sitios verificados de PhishTank (uno por dominio) y 20.000 dominios legítimos. Medido con la versión 0.1.6.

| Se considera alerta | Listas | Precisión | Exhaustividad | Falsos positivos | VP | FN | FP | VN |
|---|---|---|---|---|---|---|---|---|
| Bajo o más | Apagadas | 98,1 % | 6,3 % | 0,1 % | 989 | 14760 | 19 | 19981 |
| Bajo o más | Activadas | 97,6 % | 29,3 % | 0,6 % | 4611 | 11138 | 112 | 19888 |
| Medio o más | Apagadas | 99,4 % | 3,9 % | 0,0 % | 620 | 15129 | 4 | 19996 |
| Medio o más | Activadas | 97,8 % | 27,7 % | 0,5 % | 4365 | 11384 | 97 | 19903 |

- **Es optimista:** las listas pueden alimentarse de PhishTank, y parte de las marcas protegidas se eligió mirando sus casos.
- **Con phishing muy reciente aportan poco:** sobre 296 sitios de la lista comunitaria de [OpenPhish](https://openphish.com) la detección pasa de 3,4 % a 4,7 %.
- Tras revisar las falsas alarmas se exceptuaron 14 plataformas compartidas (antes eran 126 en lugar de 112), así que esa cifra es algo favorable.

### Cuánto aportan las consultas en línea
| Muestra | Casos | Solo reglas | Con las listas | Con las listas y el DNS de seguridad |
|---|---|---|---|---|
| OpenPhish, phishing muy reciente | 296 | 3,4 % | 4,7 % | **86,8 %** |
| PhishTank | 600 | 5,8 % | 30,3 % | **74,7 %** |
| Tranco, dominios legítimos (falsas alarmas) | 1.000 | 0,1 % | 0,8 % | 0,9 % |

- Cloudflare puede nutrirse de estas mismas fuentes: con un engaño que nadie haya visto, el resultado será menor.
- Se repite con `npm run listas` y `npm run medir:linea`.

### Con el contenido de la página y de los correos
- **Sitios legítimos reales** (versión 0.1.6): de 46 páginas abiertas con las listas activadas, 41 quedaron "Sin señales" y 5 "Bajo" por descargas oficiales o marcos ocultos.
- **Páginas y correos de ejemplo propios:** sirven para evitar regresiones.
- **Sin medir:** la detección sobre ataques reales por contenido o correo. No se visitan sitios maliciosos.

## Limitaciones
- No es un antivirus: no analiza archivos, no abre adjuntos y no detecta programas ya instalados.
- No ve formularios que envían datos solo por JavaScript, marcos de otros dominios ni texto dentro de imágenes.
- SPF, DKIM y DMARC se leen del encabezado; no se vuelven a comprobar.
- La vista normal de Gmail no muestra esos resultados, y su lectura depende de la estructura de Gmail. Se probó con una réplica y con un mensaje real en una cuenta de Gmail en español (diciembre de 2026); si Gmail cambia su estructura, puede dejar de encontrarlo.
- Las frases de engaño se reconocen en español y en inglés, y las marcas protegidas son una lista corta.
- Las listas públicas pueden tener errores y los sitios nuevos todavía no figuran.
- La advertencia automática no bloquea y no revisa los cambios posteriores a la carga.
- El panel todavía no se probó con un lector de pantalla.

## Privacidad y seguridad
- El análisis ocurre en el navegador. El contenido de páginas y correos nunca se envía. Detalle en la [política de privacidad](docs/PRIVACIDAD.md).
- Permisos mínimos al instalar (`activeTab`, `scripting`, `sidePanel`, `storage`, `contextMenus`); cada uno se justifica en [PERMISOS.md](docs/PERMISOS.md).
- La [revisión de seguridad](docs/SEGURIDAD.md) lista los hallazgos corregidos, su prueba y los riesgos que quedan. Para reportar uno, ver [SECURITY.md](SECURITY.md).

## Consumo
La advertencia automática solo revisa la pestaña que miras, cuando termina de cargar, y no deja nada ejecutándose dentro de la página. Con las listas activadas se descargan unos 5 MB comprimidos (unas 630.000 entradas); comparar una página con 250 terceros toma unos 5 ms.

## Pruebas
Con Node.js 22 o superior:

```bash
npm test                          # unitarias, sin instalar nada
npm install
npx playwright install chromium
npm run test:navegador            # análisis y extensión instalada en Chromium, con la red simulada
npm run vista                     # panel en cualquier estado: http://localhost:4173/?estado=critico
```

Incluyen entradas armadas para trabar o engañar al análisis. Para repetir la medición, crea `datos/feeds-descargados/`, deja `phishing.txt` y `legitimas.csv` en `datos/feeds-descargados/`, ejecuta `npm run listas` y luego `npm run medir -- 7 5000`. Solo lee texto: no visita ninguna dirección.

## Hoja de ruta
- Publicación en la Chrome Web Store.
- Lectura de correo en otros proveedores web.
- Revisión con lector de pantalla.
- Más marcas protegidas, contrastadas con fuentes oficiales.
- Detección de cadenas de redirecciones: hoy no se siguen.

## Documentación
[Especificación](docs/ESPECIFICACION.md) · [Decisiones](docs/DECISIONES.md) · [Permisos](docs/PERMISOS.md) · [Fuentes de inteligencia](docs/FUENTES.md) · [Privacidad](docs/PRIVACIDAD.md) · [Seguridad](docs/SEGURIDAD.md) · [Recursos de terceros](ATRIBUCIONES.md)

---

Autor: **Airam Crespo** · Licencia [MIT](LICENSE)

Desarrollado con asistencia de IA (Claude, de Anthropic), lo que consta en el historial de commits. Airam definió el alcance y las reglas de privacidad y seguridad, y revisó y probó el resultado.
