# Decisiones

## 2026-12-04 · Sin claves de API en ninguna función
Se descartaron Google Safe Browsing, la API de abuse.ch y un resumen redactado por IA, porque exigen clave. Las consultas externas que quedan (RDAP y crt.sh) no la piden.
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

Los pesos todavía no están validados con métricas. Cualquier cambio posterior se registra aquí con las cifras de antes y después.
