# Permisos

Al instalarse, Centinel pide lo mínimo para analizar **cuando la persona lo pide**. No declara `host_permissions` obligatorios ni scripts que se ejecuten solos en las páginas.

| Permiso | Para qué se usa | Qué no permite |
|---|---|---|
| `activeTab` | Leer la pestaña actual después de un clic en el ícono o en el menú del clic derecho | Leer otras pestañas, o la misma pestaña después de pasar a otro sitio |
| `scripting` | Inyectar las funciones que leen el DOM (`extraer-pagina.js`), el mensaje abierto en Gmail (`extraer-correo.js`) y el texto de un enlace | Ejecutar código descargado de internet |
| `sidePanel` | Mostrar el resultado junto a la página | — |
| `storage` | Guardar el resultado de cada pestaña en `storage.session`, que se borra al cerrar el navegador, y en `storage.local` las opciones y los sitios de confianza | Sincronizar datos con una cuenta |
| `contextMenus` | Agregar "Analizar enlace con Centinel" | — |

## Permisos opcionales
| Permiso | Cuándo se pide | Para qué se usa |
|---|---|---|
| `http://*/*` y `https://*/*` | Solo al activar **Analizar cada página al abrirla** | Leer la pestaña que se está mirando cuando termina de cargar y cambiar el ícono si hay riesgo |
| `https://mail.google.com/*` (parte del anterior) | Solo al activar **Revisar los correos de Gmail al abrirlos** | Leer el mensaje que la persona abre y cambiar el ícono si hay riesgo. No recorre la bandeja |

Vienen apagados. Al desactivarlo, la extensión devuelve el permiso. También se puede quitar desde `chrome://extensions`, y la función se apaga sola. Chrome describe este permiso como "leer y cambiar tus datos en los sitios web": Centinel lo usa solo para leer.

## Privacidad
- El análisis ocurre en el navegador. Con las opciones apagadas, la extensión no hace ningún pedido a internet.
- Al activar las consultas en línea, envía el nombre del sitio analizado a `security.cloudflare-dns.com` y `rdap.org`, que redirige la pregunta al servidor del registro del dominio. Con el análisis automático, esto incluye los sitios que la persona visita. No necesita un permiso adicional, porque esos servicios aceptan pedidos de cualquier origen.
- Al activar las listas de amenazas, descarga archivos públicos desde `raw.githubusercontent.com` y `malware-filter.gitlab.io`, sin cookies ni referencia. No necesita un permiso adicional. Ver [FUENTES.md](FUENTES.md).
- Para comparar los terceros, lee de la pestaña analizada las direcciones de sus scripts, marcos y pedidos, y se queda solo con el origen. No intercepta el tráfico.
- No guarda las páginas completas. Conserva el veredicto y la evidencia de cada señal (direcciones y fragmentos breves) hasta que la pestaña carga otra página, se cierra o se cierra el navegador.
- Los enlaces que se analizan no se abren.
- Un correo se lee desde la pantalla de Gmail, desde el texto que la persona pega o desde un `.eml` que elige. No se descarga, no se envía, no se hacen consultas en línea sobre él y sus adjuntos no se abren.
- Copiar el informe usa el portapapeles solo al pulsar el botón; no lo lee nunca.
- Los enlaces a MITRE ATT&CK y a las fuentes de investigación se abren solo si la persona los pulsa.

## Cómo se comprueba
- `pruebas/extension.js` instala la extensión en Chromium y verifica que sin un clic en el ícono no puede leer la página.
- `pruebas/automatico.js` verifica que la función viene apagada, que advierte al activarla y que deja de analizar al desactivarla. Usa una copia con el permiso ya concedido, porque el diálogo de Chrome no se puede aceptar desde una prueba.
- `pruebas/unitarias/vista.test.js` falla si se agrega un permiso.

## Política de contenido
Las páginas de la extensión declaran `default-src 'self'`, sin objetos, formularios ni marcos. `connect-src` admite destinos HTTPS porque rdap.org redirige a cada registro.

## Permisos que podrían pedirse más adelante
Ninguno previsto. Si una función nueva necesita uno, será opcional, con explicación, y se documentará aquí.
