# Centinel — especificación

Versión del documento: 2026-12-09 · Autor del proyecto: Airam Crespo

## 1. Objetivo y público
- **Usuario:** cualquier persona que navega o lee correo, y analistas que necesitan documentar un caso.
- **Problema:** las alertas existentes dicen "peligroso" sin explicar por qué. Quien no es técnico no aprende a reconocer un ataque, y quien es técnico no obtiene los indicadores para documentarlo.
- **Propuesta:** un panel que desarma cada sitio o correo señal por señal, con evidencia, peso y técnica de MITRE ATT&CK, y que exporta un informe tipo SOC con los IOC.
- **Criterios de calidad:** criterio de analista (detección, triage, documentación), buenas prácticas de seguridad en el propio código (permisos mínimos, privacidad, sin secretos) y medición honesta del rendimiento.
- **Sin claves de API:** ninguna función requiere clave, cuenta ni servicio de pago.

## 2. Alcance por versión

### v0.1 — Análisis de página y enlaces (base del proyecto)
- Botón en la barra que abre el **panel lateral** y analiza la pestaña activa a pedido.
- **Insignia en el ícono** con el nivel (texto corto, no solo color) y forma de advertencia desde "Medio", sin clic, cuando la persona activa el análisis automático en el panel.
- Detectores locales de página y de URL (sección 3.1 y 3.2).
- Puntaje 0–100, nivel (Sin señales / Bajo / Medio / Alto / Crítico) y solidez de la evidencia.
- Lista de señales con: título, explicación en lenguaje simple, evidencia exacta (el fragmento, la URL, el valor), peso y técnica ATT&CK.
- "Analizar enlace" desde el menú contextual (clic derecho sobre un enlace) sin abrirlo.
- Opciones, todas apagadas al instalar: análisis de cada página al abrirla, listas públicas de amenazas y consultas en línea.

### v0.2 — Correos e informe
- Con un mensaje abierto en Gmail, el ícono lo analiza desde la pantalla, sin descargarlo.
- Opción, apagada por defecto, para revisar cada mensaje al abrirlo, con permiso solo para `mail.google.com`.
- En "Mostrar original", o pegando el mensaje completo, se analizan también las cabeceras (sección 3.3). Se admiten archivos `.eml`.
- Informe en Markdown y JSON con un clic (sección 5).
- Sitios de confianza para corregir falsas alarmas.
- No se lee la bandeja completa: solo el correo que la persona abre o entrega.

### Métricas (hechas junto con la v0.2)
- Matriz de técnicas ATT&CK de las señales detectadas, dentro del informe.
- Scripts de medición (`npm run medir`, `npm run listas`, `npm run medir:linea`) con resultados publicados en el README (sección 6).

### Después (ideas, sin compromiso)
- Historial local de análisis con búsqueda.
- Exportación STIX 2.1 de los IOC.
- Modo "entrenamiento": muestra un correo de ejemplo y pide marcar las señales antes de revelarlas.

## 3. Detectores

Cada detector es una **función pura** que recibe datos ya extraídos y devuelve `[]` o una lista de señales:

```js
{
  id: 'formulario-credenciales-externo',
  titulo: 'El formulario envía tu contraseña a otro dominio',
  explicacion: 'Esta página pide contraseña, pero los datos se mandan a un dominio distinto del que ves en la barra.',
  evidencia: { accion: 'https://colector.xyz/p.php', dominioPagina: 'aurora-ayuda.example' },
  peso: 35,                      // aporte al puntaje
  confianza: 'alta',             // alta | media | baja
  attack: ['T1566.002', 'T1056.003'],
  categoria: 'pagina'            // pagina | url | dominio | correo
}
```

### 3.1 Página (content script inyectado a pedido; solo lee el DOM)
| id | Qué detecta | Peso orientativo | ATT&CK |
|---|---|---|---|
| formulario-credenciales-externo | input password cuyo form.action apunta a otro dominio, o a http | 35 | T1566.002, T1056.003 |
| formulario-credenciales-http | campo de contraseña en página sin HTTPS | 25 | T1566.002 |
| marca-suplantada | logo, título o textos de una marca de `datos/marcas.json` en un dominio que no le pertenece | 30 | T1656, T1036 |
| favicon-ajeno | favicon cargado desde el dominio de una marca conocida | 10 | T1036 |
| pide-datos-sensibles | campos de tarjeta, CVV, clave de banco, código 2FA, semilla de billetera | 20 | T1056.003 |
| urgencia-presion | textos de urgencia o amenaza ("tu cuenta será suspendida", "últimas 24 horas") | 8 | T1566 |
| codigo-ofuscado | scripts inline con eval/atob/unescape encadenados o cadenas codificadas largas | 10 | T1027 |
| clic-derecho-bloqueado | bloqueo de clic derecho, de selección o de devtools | 5 | T1027 |
| iframe-invisible | iframes ocultos o de tamaño 0 hacia otros dominios | 10 | T1189 |
| descarga-automatica | descargas lanzadas sin interacción o adjuntos ejecutables (.exe, .scr, .js, .iso, .lnk, .hta) | 25 | T1204.002 |

### 3.2 URL y dominio (local + consultas opcionales)
| id | Qué detecta | Peso | ATT&CK |
|---|---|---|---|
| typosquatting | distancia de edición baja o sustitución de caracteres (0↔o, 1↔l, rn↔m) respecto de marcas protegidas | 30 | T1583.001 |
| homografo-idn | punycode (`xn--`) o mezcla de alfabetos (cirílico en un dominio latino) | 30 | T1583.001, T1036 |
| marca-en-subdominio | la marca aparece en un subdominio o en la ruta, no en el dominio registrado (`paypal.com.verificar-cuenta.xyz`) | 25 | T1036 |
| tld-riesgo | TLD de `datos/tld-riesgo.json` | 5 | — |
| ip-como-host | la URL usa una IP en vez de un dominio | 15 | T1583 |
| arroba-en-url | `@` antes del host para disfrazar el destino real | 20 | T1036 |
| acortador | acortador de URLs (no se sigue la cadena de redirecciones) | 5 | T1608.005 |
| dominio-nuevo | dominio registrado hace menos de 30 días (consulta RDAP, opcional) | 20 | T1583.001 |
| bloqueado-por-dns | el DNS de seguridad de Cloudflare bloquea el nombre (consulta opcional) | 60 | T1566.002 |
| en-lista-de-phishing | figura en la lista de Phishing.Database descargada (opcional) | 55 | T1566.002 |
| en-lista-de-malware | figura en URLhaus, vía malware-filter (opcional) | 55 | T1608.001 |
| en-lista-de-amenazas | figura en HaGeZi Threat Intelligence (opcional) | 45 | T1566.002 |
| en-lista-de-estafas | figura en HaGeZi Fake (opcional) | 40 | T1583.001 |
| recurso-de-amenaza | carga código de un tercero listado (opcional) | 35 | T1189 |
| pegar-comando | pide abrir una ventana del sistema y pegar un comando | 55 | T1204.004 |
| falsa-alerta-de-virus | anuncia una infección y presiona a llamar o no cerrar | 35 | T1566.004 |
| cebo-de-notificaciones | pide pulsar "Permitir" para continuar | 30 | T1204 |
| minero-de-criptomonedas | minería en el navegador | 30 | T1496.001 |
| falsa-actualizacion | actualización del navegador ofrecida como archivo | 25 | T1189 |
| texto-vs-destino | el texto del enlace muestra un dominio y el href lleva a otro | 25 | T1566.002 |
| combosquatting | nombre de marca combinado con otras palabras en el dominio registrado | 25 | T1583.001, T1036 |
| alojamiento-gratuito | sitio en un servicio donde cualquiera puede publicar | 5 | T1583.006 |
| dominio-internacional | punycode legítimo, sin mezcla de alfabetos ni imitación | 5 | — |

Para obtener el "dominio registrado" se usa la **Public Suffix List** (incluida como archivo local en `ext/datos/`), no un recorte ingenuo por puntos.

### 3.3 Correo
| id | Qué detecta | Peso | ATT&CK |
|---|---|---|---|
| correo-adjunto-disfrazado | doble extensión o caracteres que invierten el nombre | 55 | T1566.001, T1036.007 |
| correo-adjunto-ejecutable | adjunto que puede ejecutar código | 45 | T1566.001, T1204.002 |
| correo-remitente-suplanta-marca | nombre visible de una marca con una dirección de otro dominio | 35 | T1656, T1566 |
| correo-dmarc-falla | DMARC no superado según el encabezado | 35 | T1566, T1656 |
| correo-nombre-con-otra-direccion | el nombre visible muestra una dirección que no es la real | 30 | T1656, T1036 |
| correo-adjunto-con-macros | documentos con macros | 30 | T1566.001, T1204.002 |
| correo-formulario | pide la contraseña dentro del mensaje | 25 | T1566.002, T1056.003 |
| correo-adjunto-html | página web adjunta | 25 | T1566.001, T1027.006 |
| correo-spf-dkim-falla | SPF o DKIM no superados, sin DMARC superado | 15 | T1566 |
| correo-responder-a-otro-dominio | Reply-To en otro dominio | 15 | T1656 |
| correo-adjunto-comprimido | archivo comprimido | 8 | T1566.001 |

Además se aplican los detectores de dirección sobre el remitente y sobre cada enlace, el de urgencia y los de trampas.

### 3.4 Consultas externas (opcionales, desactivadas por defecto)
- **DNS de seguridad de Cloudflare** y **RDAP** (antigüedad del dominio). Ninguno pide clave. **crt.sh** (`certificado-nuevo`) quedó fuera porque no respondía de forma fiable.
- Al DNS se envía el nombre del sitio y a RDAP el dominio registrado; nunca la dirección completa.
- Antes de implementar cada una, revisar sus términos de uso y sus límites, y documentarlos en `docs/PERMISOS.md`. Si un servicio falla, el análisis local sigue y se indica "consulta externa no disponible".
- Las respuestas se guardan en caché local con vencimiento (1 h el DNS y 24 h RDAP) para no repetir consultas.

## 4. Puntaje
- `puntaje = min(100, suma de pesos)`, con un tope por categoría para que muchas señales débiles no igualen una fuerte.
- **Combinaciones que elevan el nivel:** marca suplantada + formulario de credenciales ⇒ mínimo "Alto".
- **Marcas protegidas:** en sus dominios bajan las señales de contenido, nunca las de URL y dominio.
- **Sitios de confianza de la persona:** bajan todas las señales, salvo las de trampas activas (ver `docs/DECISIONES.md`).
- **Niveles:** 0–9 Sin señales · 10–29 Bajo · 30–54 Medio · 55–79 Alto · 80–100 Crítico.
- **Solidez de la evidencia:** cada señal tiene una confianza (alta, media o baja) que se muestra como evidencia sólida, moderada o débil. El veredicto es "sólida" si las señales firmes explican al menos la mitad de los puntos; "moderada" si lo logran las firmes y las intermedias; si no, "débil". En un dominio de confianza, las señales de contenido rebajadas cuentan como débiles.
- Los pesos viven en `ext/src/pesos.js` para ajustarlos con la medición, y cada cambio de pesos se registra en `docs/DECISIONES.md` con las métricas antes y después.

## 5. Informe SOC (v0.2)
Markdown y JSON con:
- Fecha y hora (UTC y local), URL analizada, dominio registrado, veredicto, puntaje y solidez de la evidencia.
- Resumen de 3 líneas: qué es, qué intenta y qué hacer.
- Tabla de señales con evidencia y ATT&CK.
- **IOC:** dominios, URLs, IPs y hashes SHA-256 de adjuntos si los hay. Se muestran "defangeados" (`hxxps://dominio[.]xyz`) para copiarlos sin riesgo.
- Recomendaciones: no ingresar datos, reportar el sitio (con enlaces a los formularios oficiales de reporte), cambiar la contraseña si ya se ingresó.

## 6. Métricas
- **Conjunto de prueba:** URLs de phishing recientes de feeds públicos (Phishing.Database, con licencia MIT y sin clave) y URLs legítimas (sitios populares y páginas de inicio de sesión reales).
- **Importante:** la medición **no** visita los sitios maliciosos con un navegador real. Mide solo los detectores de URL y dominio, más fixtures de páginas guardadas a mano en `pruebas/fixtures/`. Si alguna vez se renderiza algo, se hace en un contenedor aislado y sin credenciales.
- Se informan precisión, exhaustividad (recall), tasa de falsos positivos y la matriz de confusión, separadas por detector y en conjunto.
- Los resultados se publican en el README con fecha, tamaño de la muestra y limitaciones explicadas con honestidad.

## 7. Arquitectura
```
ext/
  manifest.json          MV3; permisos: activeTab, scripting, sidePanel, storage, contextMenus
  src/fondo.js           service worker: ícono, menú contextual y análisis
  src/extraer-pagina.js  función inyectada que devuelve un objeto plano con lo necesario del DOM
  src/extraer-correo.js  función inyectada que lee el mensaje abierto en Gmail
  src/validar-pagina.js  valida y recorta lo que llega de la página
  src/analizar.js        junta detectores y puntaje
  src/correo/            lectura de .eml, HTML y cabeceras; remitente, enlaces y adjuntos
  src/detectores/        url.js, pagina.js, enganos.js, lista.js, reputacion.js, avisos.js
  src/informe.js         Markdown, JSON e indicadores desarmados
  src/recomendaciones.js acciones según el nivel y las señales
  src/confianza.js       sitios de confianza de la persona
  src/consultas.js       DNS de seguridad y RDAP (opcionales, con caché)
  src/lista-amenazas.js  listas públicas: descarga y consulta local
  src/red.js             lectura de respuestas con tope
  src/puntaje.js, pesos.js, dominio.js, cargar-datos.js
  src/vista.js, panel.js panel lateral
  panel.html, estilos/, fuentes/, icons/
  datos/                 marcas, tld-riesgo, acortadores, alojamientos, palabras-gancho, urgencia,
                         proveedores-identidad, marcos-conocidos y public_suffix_list.dat
```
- **Flujo:** clic → `chrome.scripting.executeScript(extraer-pagina)` → objeto plano → detectores → consultas opcionales en el service worker → puntaje → panel.
- Los mensajes entre la página y la extensión se validan (forma y tipos) antes de usarse: el contenido de la página es **no confiable**.
- Nada del DOM analizado se inserta con innerHTML en el panel; siempre `textContent`.

## 8. Interfaz
- **Panel lateral:** encabezado con veredicto grande (texto, ícono y color), puntaje y solidez de la evidencia; debajo, señales ordenadas por peso, cada una desplegable con explicación, evidencia y ATT&CK (con enlace a attack.mitre.org).
- **Estados:** sin analizar, analizando (esqueleto), sin señales, con señales, error, página no analizable (chrome://, Web Store, PDF).
- **Dirección estética:** "Ficha de incidente", utilitaria y editorial, con tema claro y oscuro según el sistema, una tipografía mono solo para la evidencia y los IOC, y el nivel de riesgo como protagonista. Sin el cliché hacker (verde sobre negro, fuentes de terminal en todo, efectos glitch). Detalle en [DESIGN.md](../DESIGN.md).
- Motion "vivo": el medidor de puntaje se llena hasta su valor, las señales entran escalonadas y el ícono del escudo reacciona al terminar el análisis.

## 9. Documentación y publicación
- **README.md (español) y README.en.md:** qué es, demostración, cómo instalarla, cómo funciona (diagrama), detectores con ATT&CK, privacidad y permisos, métricas, limitaciones, hoja de ruta y licencia (MIT).
- **docs/DECISIONES.md:** por qué análisis local, por qué funciones puras, por qué estos pesos, qué se descartó y por qué.
- **docs/DEMO.md:** guion de una demo de 60–90 s: un correo falso analizado señal por señal, con el informe al final. Usar **fixtures propios y marcas ficticias o claramente rotuladas como ejemplo**; nunca phishing real activo en pantalla.
- **Chrome Web Store:** pendiente; se publicará tras probar Gmail con una cuenta real y un lector de pantalla. Política de privacidad en `docs/PRIVACIDAD.md`. Para la tienda **no** se usa el campo `"key"` del manifest.

## 10. Criterios de terminado de la v0.1
- [x] Carga sin errores en Chrome; permisos justificados en docs/PERMISOS.md.
- [x] Al menos 12 detectores de página y URL con pruebas unitarias que pasan.
- [x] Fixtures: 10 páginas de phishing simuladas (marcas ficticias) y 10 legítimas; ninguna legítima por encima de "Bajo".
- [x] Panel con teclado, contraste AA y `design-verify.js` sin fallas.
- [ ] Prueba del panel con un lector de pantalla.
- [x] README con demostración y sección de privacidad.
- [x] Cambios registrados en commits de git y decisiones al día.
