# Cómo contribuir

Gracias por querer mejorar Centinel. Es un proyecto personal pequeño: los cambios claros y probados se revisan más rápido.

## Antes de empezar
- Para un cambio grande, abre primero un issue y cuéntame la idea.
- Una falsa alarma o un sitio peligroso sin señales se reportan con la plantilla **Resultado del análisis**. Una vulnerabilidad se reporta en privado: ver [SECURITY.md](SECURITY.md).
- Usa páginas y correos de ejemplo. No publiques datos personales ni enlaces a sitios maliciosos activos.

## Reglas del proyecto
1. **Sin claves, cuentas ni pagos.** Ninguna función puede depender de ellos.
2. **Privacidad.** El contenido de páginas y correos no sale del navegador. A servicios externos solo van nombres de sitios, y solo si la persona activa la opción.
3. **Permisos mínimos.** Todo permiso nuevo se justifica en [docs/PERMISOS.md](docs/PERMISOS.md).
4. **Nada de la página se ejecuta.** No se abren adjuntos, no se siguen enlaces sospechosos con la sesión de la persona ni se envían formularios.
5. **Sin dependencias en ejecución.** JavaScript plano, sin framework ni bundler.
6. **Texto visible en español neutro.** Sin voseo ni regionalismos. El color nunca es la única señal del nivel de riesgo.

## Preparar el entorno
Requiere Node.js 22 o superior.

```bash
npm ci
npx playwright install chromium
npm test                 # unitarias
npm run test:navegador   # extensión instalada en Chromium
```

Para ver el panel en cualquier estado: `npm run vista` y abre `http://localhost:4173/?estado=critico`. Para probar a mano: `npm run practica`.

## Agregar o cambiar un detector
- Es una función pura en `ext/src/detectores/`: recibe datos ya extraídos y devuelve una lista de señales.
- Su peso va en `ext/src/pesos.js` y su técnica de [MITRE ATT&CK](https://attack.mitre.org) en la señal.
- Lleva su prueba unitaria y, si lee páginas, su fixture en `pruebas/fixtures/`.
- Si cambia pesos o reglas, repite la medición (`npm run medir`) y anota el antes y el después en [docs/DECISIONES.md](docs/DECISIONES.md).
- Agrega la señal a la tabla del README.

## Commits y solicitudes de cambio
- Mensajes en español con Conventional Commits: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`, `ci:`. Si el porqué no es obvio, va en el cuerpo.
- La integración continua debe pasar. Completa la lista de la plantilla de la solicitud.

---

**English:** open an issue for big changes, keep the rules above (no API keys, local-first, minimal permissions, no dependencies at runtime), run `npm test` and `npm run test:navegador`, and use Conventional Commits. The interface and docs are in Spanish.
