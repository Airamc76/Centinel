# DESIGN.md — Centinel

> Las reglas de calidad (accesibilidad WCAG 2.2 AA, proceso, motion y checklist) valen para todo el proyecto.
> Este archivo define solo la identidad. Ante conflicto sin excepción declarada, gana la regla de calidad.

## Identidad
Nombre / marca:              Centinel
Propósito y audiencia:       Explicar señal por señal por qué una página, un enlace o un correo es phishing. Lo usan personas no técnicas y analistas, en un panel lateral angosto (320–480 px).
Dirección estética:          "Ficha de incidente": utilitaria y editorial, como el expediente de un caso. Sin estética hacker (verde sobre negro, terminal en todo, glitch).
Diferenciador:               Barra de evidencia: el medidor de puntaje está formado por un segmento por señal, con ancho igual a su peso, así se ve de dónde sale cada punto.
Tipografía display / lectura / mono: Bricolage Grotesque / IBM Plex Sans / IBM Plex Mono (solo evidencia, URL e IOC). Licencia SIL OFL, autoalojadas en `ext/fuentes/`; nunca se cargan desde internet.
Logo (marca + lockup):       Escudo de trazo grueso con una pupila horizontal (alguien que vigila) + "Centinel" en la fuente display. En línea en `ext/panel.html` e íconos PNG de 16, 32, 48 y 128 px en `ext/icons/`.
Motivo de fondo por sección: Planos tonales. El encabezado del veredicto tiñe su superficie con el color del nivel.
Efecto de scroll principal:  Ninguno; en un panel de lectura el movimiento ocurre al cambiar de estado.
Nivel de motion:             vivo (CSS puro): la barra de evidencia se llena, las señales entran escalonadas y el escudo reacciona al terminar.
Set de íconos:               Lucide (ISC), como SVG en línea.
Tono de voz:                 Analista que explica con calma: qué pasa, por qué importa y qué hacer. Español neutro. Nunca "100 % seguro" ni "sitio seguro".
Referencias:                 https://primer.style (densidad y estados) · https://carbondesignsystem.com (datos y evidencia)

## Tokens
:root {
  --background: #F3F6F5;  --foreground: #132120;  --card: #FFFFFF;  --muted: #E6ECEB;  --muted-foreground: #485957;
  --primary: #0A5A61;  --primary-foreground: #FFFFFF;  --accent: #0A5A61;  --border: #CBD6D4;  --border-control: #6F827F;  --ring: #0A5A61;  --destructive: #981A30;
  --nivel-sin: #40585A;  --nivel-bajo: #1B5A8C;  --nivel-medio: #7C4F00;  --nivel-alto: #9E3F0A;  --nivel-critico: #981A30;
  --radius-sm: 4px;  --radius-md: 8px;  --radius-lg: 14px;  --radius-full: 999px;
  --font-display: "Bricolage Grotesque", sans-serif;  --font-body: "IBM Plex Sans", sans-serif;  --font-mono: "IBM Plex Mono", monospace;
  --dur-rapida: 120ms;  --dur-media: 220ms;  --dur-lenta: 600ms;  --ease-salida: cubic-bezier(.2, .8, .2, 1);
}
@media (prefers-color-scheme: dark) {
  :root {
    --background: #101716;  --foreground: #EAF1EF;  --card: #192321;  --muted: #23312F;  --muted-foreground: #A8BBB8;
    --primary: #72C7CE;  --primary-foreground: #05272A;  --accent: #72C7CE;  --border: #2E3D3B;  --border-control: #6B817E;  --ring: #72C7CE;  --destructive: #FF94A4;
    --nivel-sin: #B4C6C3;  --nivel-bajo: #8FC2F0;  --nivel-medio: #EDBC5E;  --nivel-alto: #F79E6E;  --nivel-critico: #FF94A4;
  }
}

## Componentes propios
- Veredicto: nombre del nivel en texto grande + ícono propio del nivel + puntaje y solidez de la evidencia, con una frase que la explica. El color nunca va solo.
- "Sin señales" usa un neutro, nunca verde: no es una garantía de seguridad.
- Señal: fila desplegable (`details`) con título, peso, explicación, evidencia en mono y enlace a ATT&CK.
- Íconos por nivel: sin señales `shield`, bajo `info`, medio `triangle-alert`, alto `shield-alert`, crítico `octagon-x`.

- Fuentes de investigación: botones secundarios de 44 px dentro de un desplegable, con ícono de enlace externo.
- Interruptores de opciones: casilla con `role="switch"`; la posición de la perilla indica el estado además del color.
- Ícono de la barra desde "Medio": triángulo ámbar (`!`), escudo naranja (`!`) y octágono rojo (`×`), con la etiqueta de texto del nivel.

## Excepciones declaradas
ninguna

## Registro de decisiones
- 2026-12-04: v0.2.0. Sección "Analizar un correo" con Gmail como camino principal y el pegado y el archivo plegados; informe del caso con un botón primario; la confianza en un sitio se muestra con borde punteado y se confirma si el riesgo es alto.
- 2026-12-04: panel implementado en `ext/estilos/panel.css`. La barra de evidencia resalta el tramo de la señal que tiene el puntero o el foco; el ajuste por combinación es un tramo punteado. Contraste medido sobre el veredicto: texto 5,77:1 o más.
- 2026-12-04: creado a partir de docs/ESPECIFICACION.md (todavía no había código de interfaz); la identidad es una propuesta pendiente de confirmación.
- 2026-12-04: tema claro y oscuro según el sistema, porque el panel convive con páginas de cualquier tono. Contraste de texto medido: mínimo 5,54:1 en claro y 6,46:1 en oscuro; bordes de control sobre 3:1.
