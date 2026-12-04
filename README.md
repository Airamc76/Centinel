# Centinel

> Extensión de Chrome contra el phishing que explica por qué algo es peligroso, señal por señal y con su técnica de MITRE ATT&CK.

**Estado:** en desarrollo (v0.1). El motor de análisis funciona y está probado. **Todavía no se puede instalar en Chrome:** faltan el manifest y el panel lateral.

## Qué funciona hoy

| Parte | Estado |
|---|---|
| Análisis de direcciones y dominios | Listo |
| Análisis del contenido de una página | Listo |
| Puntaje, nivel y confianza | Listo |
| Panel lateral y menú contextual | Pendiente |
| Consultas de antigüedad del dominio y certificados | Pendiente |
| Correos de Gmail | Pendiente (v0.2) |
| Informe tipo SOC con IOC | Pendiente (v0.3) |

## Cómo funciona

```
pestaña activa → extraer-pagina.js → validación → detectores de URL y de página → puntaje → veredicto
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
| tld-riesgo | Terminación de dominio muy abusada | 5 | — |
| alojamiento-gratuito | Sitio en un servicio donde cualquiera publica | 5 | T1583.006 |
| dominio-internacional | Dominio con caracteres internacionales | 5 | — |
| clic-derecho-bloqueado | Bloqueo del clic derecho o de F12 | 5 | T1027 |

**Niveles:** 0–9 Sin señales · 10–29 Bajo · 30–54 Medio · 55–79 Alto · 80–100 Crítico. "Sin señales" no significa que un sitio sea seguro.

## Métricas

### Solo con la dirección, sin abrir la página
Medición del 4 de diciembre de 2026 con 5.000 URL de phishing y 5.000 dominios legítimos, en una muestra que no se usó para ajustar las reglas.

| Se considera alerta | Precisión | Exhaustividad (recall) | Falsos positivos | VP | FN | FP | VN |
|---|---|---|---|---|---|---|---|
| Bajo o más | 98,6 % | 8,5 % | 0,1 % | 426 | 4574 | 6 | 4994 |
| Medio o más | 98,5 % | 3,9 % | 0,1 % | 197 | 4803 | 3 | 4997 |

**Cómo leerlo:** cuando la dirección alerta, casi siempre acierta, pero **la mayoría del phishing no se delata por la dirección**. Usa sitios comprometidos, nombres al azar o alojamientos gratuitos. Para eso está el análisis del contenido.

- Phishing: [Phishing.Database](https://github.com/Phishing-Database/Phishing.Database) (MIT), lista de enlaces activos.
- Legítimos: los 100.000 primeros dominios de [Tranco, lista 94LV2](https://tranco-list.eu/list/94LV2).
- Limitaciones: de los legítimos solo se prueba la portada, así que los falsos positivos en páginas interiores pueden ser mayores. La precisión supone una mezcla de 50 % y 50 %, que no es la del tráfico real. Las listas pueden tener errores.

### Con el contenido de la página
- **Sitios legítimos reales:** de 34 páginas abiertas (accesos, bancos, noticias, descargas), 31 quedaron "Sin señales" y 3 "Bajo". Ninguna superó "Bajo".
- **Páginas de ejemplo propias:** 11 de phishing simulado y 11 legítimas dan el resultado esperado. Sirven para evitar regresiones; no miden la precisión frente a ataques reales.
- **Sin medir:** la detección del contenido sobre phishing real. No se visitan sitios maliciosos.

## Limitaciones conocidas
- No ve formularios que envían los datos solo por JavaScript ni contenido dentro de marcos de otros dominios.
- Las marcas protegidas son una lista corta, con foco en Argentina y servicios globales. Una marca que no está no se reconoce.
- El texto dentro de imágenes no se analiza.

## Sin claves de API
Ninguna función pide cuenta, clave ni servicio de pago.

## Pruebas
Con Node.js 22 o superior:

```bash
npm test                          # unitarias, sin instalar nada
npm install
npx playwright install chromium
npm run test:navegador            # en Chromium, con la red simulada
```

Para repetir la medición, descarga las listas en `datos/feeds-descargados/` (`phishing.txt` y `legitimas.csv`) y ejecuta `npm run medir -- 2 5000`. Solo lee texto: no visita ninguna dirección.

## Documentación
- [Especificación](docs/ESPECIFICACION.md)
- [Decisiones](docs/DECISIONES.md)

Autor: Airam Crespo · Licencia: MIT
