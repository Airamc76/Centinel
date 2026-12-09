# Decisiones

## 2026-12-04 · Sin claves de API en ninguna función
Se descartaron Google Safe Browsing, la API de abuse.ch y un resumen redactado por IA, porque exigen clave. Las consultas externas que quedan no la piden (al final fueron RDAP y el DNS de Cloudflare; crt.sh se descartó).
El análisis de la v0.1 corre completo en el navegador y las pruebas no necesitan cuentas ni claves. Es un repositorio público: no debe existir ningún secreto que filtrar ni una función principal que dependa de un tercero.

## 2026-12-04 · Detectores como funciones puras
Reciben texto y listas, y devuelven señales. Se prueban con Node sin abrir un navegador ni visitar ninguna dirección.

## 2026-12-04 · Las listas viven en `ext/datos/`
Una extensión solo puede leer archivos de su propia carpeta y la v0.1 no usa bundler. La carpeta `datos/` de la raíz queda para los feeds de medición, que no se suben.

## 2026-12-04 · Public Suffix List incluida
Archivo de publicsuffix.org, versión 2026-12-03, licencia MPL 2.0. Incluye la sección privada: así `alguien.github.io` se trata como un dominio de su propio dueño.

## 2026-12-04 · Señales agregadas a la especificación
- `combosquatting` (25): nombre de marca combinado con otras palabras (`mercadolibre-ayuda.com`). La tabla original no lo cubría.
- `dominio-internacional` (5, confianza baja): punycode legítimo, como `peña.com.ar`. Con 30 puntos, todo dominio con ñ quedaría en "Medio". `homografo-idn` queda para la mezcla de alfabetos o la imitación de una marca.

## 2026-12-04 · Cómo se evitan falsos positivos
- Distancia de edición solo en nombres de 6 letras o más (2 cambios desde 9).
- Las marcas que son palabras comunes (`apple`, `amazon`) exigen más contexto.
- Cada marca tiene excepciones: `cloud` no es `icloud`, `finance` no es `binance`.
- La marca en la ruta solo cuenta si aparece su dominio completo.
- Las IP de red local no puntúan.

## 2026-12-04 · Cómo se obtiene el permiso
El panel se abre desde `action.onClicked` y no con `openPanelOnActionClick`, porque solo así el clic concede `activeTab`. Se descartó pedir acceso a todos los sitios: sería más cómodo, pero la extensión podría leer cualquier página en todo momento.

## 2026-12-04 · Vigencia de un resultado
Se guarda por pestaña junto con el identificador del documento. Cuando la pestaña vuelve a cargar, se comprueba que el documento sea el mismo: así un marco publicitario no borra el resultado, y otra página nunca hereda un veredicto ajeno.

## 2026-12-04 · El panel como superficie segura
- Todo lo que viene de una página entra como texto. No se usa `innerHTML`.
- Los caracteres invisibles o que invierten la lectura se muestran con su código.
- Las fuentes y los íconos viajan dentro de la extensión.

## 2026-12-04 · Más riesgos que el phishing
- Un solo interruptor descarga seis listas sin clave. Se eligieron midiendo: HaGeZi Threat Intelligence llevó la detección en PhishTank de 12,4 % a 29,3 %.
- Pesos por lista: programas dañinos y phishing 55, amenazas 45 (la lista mezcla de todo y tuvo más falsas alarmas), estafas 40. Un dominio en varias listas cuenta una vez, porque comparten fuentes.
- Los terceros solo suman si cargan código o hacen pedidos; una imagen no. En 46 sitios reales no hubo alarmas.
- La publicidad y la grabación de sesión se avisan sin puntos: son habituales en sitios legítimos y marcarlas haría que todo diario pareciera peligroso.
- `pegar-comando` exige la instrucción, el pegado y una excusa de verificación (o un comando preparado), y descarta textos largos para no marcar artículos que explican el engaño.
- El DNS se recuerda una hora (antes un día): un bloqueo nuevo debe verse pronto.
- CERT Polska quedó fuera para no pedir otro permiso.
- Se mantiene la regla: la extensión no es un antivirus y no analiza archivos.

## 2026-12-04 · Consultas en línea
- Se integran solo servicios sin clave. Una clave dentro de una extensión publicada se puede extraer.
- Apagadas por defecto, porque envían nombres de sitios.
- El DNS de seguridad pesa 60 ("Alto") con evidencia sólida: en la medición subió la detección de phishing reciente de 3,4 % a 86,5 %, con alarmas en 8 de 1.000 sitios populares.
- `dominio-nuevo` pesa 20: también hay sitios nuevos legítimos.
- No se integró crt.sh por falta de respuesta.

## 2026-12-04 · Fuentes de inteligencia de amenazas
- Solo entra al motor lo que funciona sin clave y cuya licencia lo permite: Phishing.Database. El detalle está en `docs/FUENTES.md`.
- Se descarga la lista y se compara en el equipo; se descartó consultar cada dirección a un servicio.
- La señal pesa 55 ("Alto" por sí sola) con evidencia moderada, porque las listas tienen errores.
- La lista marcaba bancos y plataformas legítimas: se excluyen las marcas protegidas y una lista de plataformas compartidas.
- PhishTank sirvió para sumar marcas atacadas y alojamientos gratuitos, y para completar dominios oficiales que faltaban (por ejemplo, `amazon.it`). Medido en una muestra no usada: detección de 7,9 % a 8,2 % y falsos positivos de 8 a 7 sobre 5.000.

## 2026-12-04 · Advertencia automática opcional
- Para advertir sin clic hace falta leer cualquier página. Se pide como permiso opcional, apagado por defecto, y se devuelve al desactivarlo.
- Para gastar poco: solo la pestaña visible, 800 ms después de cargar, sin repetir si ya hay resultado para esa dirección. Se descartaron un script fijo en cada página y un observador de cambios.
- El ícono cambia de forma desde "Medio" y no en "Bajo", que también aparece en sitios legítimos.
- No se abre el panel solo: Chrome lo permite únicamente tras un gesto de la persona.

## 2026-12-04 · "Evidencia" en lugar de "confianza"
"Riesgo alto · confianza alta" se podía leer como "sitio muy confiable". Ahora se muestra la solidez de la evidencia con una frase que la explica. Además, antes bastaba una señal de confianza alta para marcar todo el veredicto; ahora cuenta de dónde salen los puntos.

## 2026-12-04 · Puntaje
- Una señal es débil hasta 10 puntos. Las débiles de una categoría suman como máximo 20, y cada categoría como máximo 70.
- Imitar una marca (`marca-suplantada`, `typosquatting` u `homografo-idn`) y pedir contraseña lleva como mínimo a 55 ("Alto"). El ajuste se muestra aparte para que los puntos cuadren.
- En un dominio de confianza las señales de contenido pesan un 25 %.

## 2026-12-04 · Reglas contra falsos positivos en páginas
- `marca-suplantada` exige que la página pida contraseña o datos sensibles: nombrar una marca es normal en noticias y tutoriales.
- "Continuar con Google" y similares no cuentan.
- Enviar la contraseña a un proveedor de identidad conocido (Auth0, Okta, Microsoft, Google) no es sospechoso. Un formulario de Google Forms sí.

## 2026-12-04 · Resistencia a páginas hostiles
- El extractor lee el DOM con los métodos de los prototipos: un `<img name="title">` no puede falsear la lectura.
- Antes de comparar texto se quitan caracteres invisibles y se unifican letras de alfabetos mezclados.
- Hay topes de largo en direcciones y en todo lo que llega de la página.

## 2026-12-04 · Fuente de phishing para medir
Phishing.Database (licencia MIT, sin clave). Se descartó OpenPhish community porque sus términos restringen publicar información derivada sin permiso.

## 2026-12-04 · Cambios después de la primera medición
Muestra de ajuste de 5.000 y 5.000, alerta desde "Bajo": la exhaustividad pasó de 4,6 % a 9,1 %, con falsos positivos en 0,1 % antes y después. Cambios: 13 marcas más, nombres largos reconocidos dentro de otras palabras, marca en el camino de sitios dudosos, y umbral de dos cambios de letra solo desde 10 letras. En muestras no usadas para ajustar: 8,5 % y 9,1 %.

`alojamiento-gratuito` se dejó en 5 puntos a propósito. Con más peso subiría la detección, pero marcaría sitios personales legítimos que la lista de control (portadas de dominios populares) no contiene.

## 2026-12-04 · Sitios de confianza
- Sirven para corregir falsas alarmas: las señales pesan un 25 %, no se compara con listas ni se consulta en línea.
- Excepción: las trampas activas (pegar un comando, falsa alerta, minería) mantienen su peso, porque un sitio legítimo puede ser comprometido.
- No se ofrece en marcas ya protegidas, en acortadores ni en la portada de una plataforma compartida. Con riesgo alto pide una segunda confirmación.
- Cambia la especificación original, que no permitía anular señales de URL: sin eso el botón no corregía las falsas alarmas.

## 2026-12-04 · Correos sin descargar nada
- Con un mensaje abierto en Gmail, el ícono lo lee desde la pantalla. No necesita permisos nuevos.
- Revisar al abrir es opcional y pide acceso solo a `mail.google.com`.
- Se descartó abrir "Mostrar original" en segundo plano o pedir el mensaje con la sesión de la persona: Centinel nunca hace pedidos en su nombre.
- Se descartó un botón insertado dentro de Gmail: obliga a dejar código permanente en la página.
- La vista normal no trae SPF, DKIM ni DMARC; se revisan en "Mostrar original" o pegando el mensaje. El archivo `.eml` queda como alternativa.
- El correo se lee con un analizador propio, sin el motor del navegador, para que nada se cargue ni se ejecute.

## 2026-12-04 · Informe del caso
- Markdown para tickets y JSON para herramientas, generados en el equipo.
- Los indicadores salen desarmados y lo que viene de la página o del correo va como código. Los dominios de la marca imitada no figuran como indicadores: son la víctima.

## 2026-12-04 · Revisión de seguridad
Hallazgos, correcciones y riesgos que quedan en [SEGURIDAD.md](SEGURIDAD.md).

## 2026-12-09 · Se retira el detector de redirecciones encadenadas
Existía como función con sus pruebas, pero ninguna parte de la extensión le entregaba una cadena de redirecciones: Centinel no las sigue. Se quitó para que el README y el código digan lo mismo; queda en el historial de git. Detectarlas es parte de la hoja de ruta.
