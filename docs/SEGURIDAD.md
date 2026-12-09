# Revisión de seguridad

Fecha: 4 de diciembre de 2026 · Versión revisada: 0.2.0

Es una revisión propia del código, con pruebas locales y asistencia de IA. **No es una auditoría independiente ni una certificación.** Ninguna prueba visitó sitios maliciosos ni servicios en producción.

## Modelo de amenazas
Centinel lee contenido escrito por quien ataca. Todo lo siguiente se trata como hostil:

| Origen no confiable | Qué se podría intentar | Defensa |
|---|---|---|
| La página analizada | Falsear o frenar la lectura, inyectar código en el panel | Lectura con los métodos de los prototipos en un mundo aislado, validación campo por campo, topes, sin `innerHTML` |
| Un correo (Gmail, texto pegado o `.eml`) | Esconder enlaces o adjuntos, hacerse pasar por el encabezado, trabar el análisis | Lector propio que no usa el navegador, topes de tamaño y profundidad, pruebas con entradas hostiles |
| El informe exportado | Que al pegarlo en un ticket active enlaces o cargue imágenes | Indicadores desarmados y contenido ajeno siempre dentro de bloques de código |
| Listas y servicios en línea | Respuestas enormes o mal formadas | Lectura por partes con tope, mínimo de entradas, solo HTTPS, sin cookies |
| Otras páginas y extensiones | Dar órdenes a Centinel | Sin `externally_connectable`, sin recursos accesibles desde la web y mensajes aceptados solo desde páginas propias |

## Hallazgos corregidos
Cada uno se reprodujo con una prueba que fallaba antes de la corrección y que queda en el repositorio.

| # | Gravedad | Hallazgo | Corrección | Prueba |
|---|---|---|---|---|
| 1 | Media | Una página podía impedir todo el análisis creando un `input` que no es de HTML | Solo se leen campos de HTML | `pruebas/e2e.js` |
| 2 | Media | Un `body` o un `title` falsos escondían el texto y el título | Se usan los accesores del documento y se lee desde la raíz | `pruebas/e2e.js` |
| 3 | Media | Cientos de campos o scripts de relleno dejaban fuera el campo de contraseña o el script importante | Los campos sensibles se leen primero; de los scripts, enlaces y marcos se toman los primeros y los últimos | `pruebas/e2e.js` |
| 4 | Media | En el encabezado de autenticación, un texto elegido por quien envía podía hacer que `dmarc=fail` se leyera como `pass` | Se descartan comillas y comentarios y cada resultado debe encabezar su tramo | `pruebas/unitarias/correo.test.js` |
| 5 | Baja | Una letra que cambia de largo en minúsculas escondía enlaces y formularios de un correo | El lector de HTML no mezcla índices de textos distintos | `pruebas/unitarias/hostil.test.js` |
| 6 | Baja | Tabulaciones dentro de una dirección, o un texto plano muy largo, dejaban contenido de un correo sin revisar | Se limpian las direcciones y cada versión del mensaje tiene su cupo | `pruebas/unitarias/hostil.test.js` |
| 7 | Baja | Las listas y las respuestas en línea se cargaban enteras en memoria antes de comprobar su tamaño | Lectura por partes, cortada al pasar el tope | `pruebas/unitarias/lista.test.js` |
| 8 | Baja | El asunto de un correo salía en el informe sin desarmar sus direcciones | Se desarma como el resto | `pruebas/unitarias/informe.test.js` |

Los hallazgos 4, 5, 6 y 8 se detectaron en funciones nuevas, antes de publicarlas. Los demás afectaban a versiones anteriores del código.

## Otras comprobaciones
- **Repositorio público:** se revisó el historial completo; no hay claves, secretos, correos personales ni rutas locales, y los commits usan la dirección `noreply` de GitHub.
- **Dependencias:** la extensión no tiene dependencias en ejecución. La única de desarrollo es Playwright; `npm audit` no reportó vulnerabilidades en la fecha de la revisión.
- **Integración continua:** permiso de solo lectura y acciones fijadas por su identificador de commit.
- **Política de contenido:** `default-src 'self'`, sin objetos, formularios ni marcos. `connect-src` admite cualquier destino HTTPS porque rdap.org redirige al servidor de cada registro; los destinos que pide el código se comprueban en `pruebas/unitarias/vista.test.js`.

## Riesgos que quedan
- No se leen marcos de otros dominios, shadow roots cerrados, texto dentro de imágenes o `canvas`, ni el medio de las páginas muy largas. Un ataque puede esconderse ahí.
- Los topes de lectura hacen posible, con esfuerzo, enterrar contenido entre relleno.
- SPF, DKIM y DMARC se leen del encabezado y no se vuelven a comprobar. Si el servidor que recibió el correo no agrega el suyo, uno escrito por quien envía parecería válido. Un archivo o texto entregado por un tercero puede estar editado.
- La lectura de Gmail depende de la estructura de su pantalla: si Gmail la cambia, puede dejar de encontrar el mensaje.
- Las listas son de terceros y no van firmadas: se confía en quien las publica y en HTTPS.
- Marcar un sitio como de confianza reduce sus advertencias. Con riesgo alto se pide una segunda confirmación.
- El veredicto y la evidencia, incluidos remitente y asunto de un correo, quedan en la memoria de sesión del navegador hasta cambiar de página, cerrar la pestaña o cerrar el navegador.

## Sin verificar
La lectura de Gmail se probó con una réplica de su estructura y con un mensaje real en una sola cuenta, con la interfaz en español (diciembre de 2026). No se probaron otros idiomas ni otras vistas de Gmail, el diálogo de permisos de Chrome ni un lector de pantalla.

## Cómo reportar un problema
Ver [SECURITY.md](../SECURITY.md).
