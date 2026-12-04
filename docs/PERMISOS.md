# Permisos

Centinel pide lo mínimo para analizar **cuando la persona lo pide**. No declara `host_permissions` ni scripts que se ejecuten solos en las páginas.

| Permiso | Para qué se usa | Qué no permite |
|---|---|---|
| `activeTab` | Leer la pestaña actual después de un clic en el ícono o en el menú del clic derecho | Leer otras pestañas, o la misma pestaña después de pasar a otro sitio |
| `scripting` | Inyectar la función que lee el DOM (`extraer-pagina.js`) y la que obtiene el texto de un enlace | Ejecutar código descargado de internet |
| `sidePanel` | Mostrar el resultado junto a la página | — |
| `storage` | Guardar el resultado de cada pestaña en `storage.session`, que se borra al cerrar el navegador | — |
| `contextMenus` | Agregar "Analizar enlace con Centinel" | — |

## Privacidad
- El análisis ocurre en el navegador. La extensión no hace pedidos a servidores externos: solo lee sus propias listas.
- No guarda las páginas completas. Conserva el veredicto y la evidencia de cada señal (direcciones y fragmentos breves) hasta que la pestaña carga otra página, se cierra o se cierra el navegador.
- Los enlaces que se analizan no se abren.
- Los enlaces a MITRE ATT&CK del panel se abren solo si la persona los pulsa.

## Cómo se comprueba
`pruebas/extension.js` instala la extensión en Chromium y verifica que sin un clic en el ícono no puede leer la página. `pruebas/unitarias/vista.test.js` falla si se agrega un permiso.

## Permisos que podrían pedirse más adelante
El análisis automático y las consultas de antigüedad y certificados (RDAP y crt.sh) todavía no existen. Cuando se agreguen, sus permisos serán opcionales, con explicación, y se documentarán aquí.
