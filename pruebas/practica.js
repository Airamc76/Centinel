// Páginas de práctica servidas en tu equipo, para ver la advertencia sin visitar sitios maliciosos.
// Uso: npm run practica   →   http://localhost:4200/
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

const plantilla = (titulo, cuerpo) => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titulo}</title>
<style>
  :root { color-scheme: light dark; }
  body { font: 1rem/1.6 system-ui, sans-serif; max-width: 32rem; margin: 0 auto; padding: 1.5rem; }
  h1 { font-size: 1.5rem; line-height: 1.2; }
  label { display: block; margin-bottom: .75rem; }
  input, button { font: inherit; min-height: 44px; padding: 0 .75rem; box-sizing: border-box; }
  input { display: block; width: 100%; }
  a { display: inline-block; min-height: 24px; }
  :focus-visible { outline: 2px solid; outline-offset: 2px; }
</style>
</head>
<body><main>
${cuerpo}
</main></body>
</html>`;

export const PAGINAS = {
  '/': plantilla('Práctica de Centinel', `<h1>Práctica de Centinel</h1>
<p>Estas páginas son de ejemplo y viven en tu equipo.</p>
<p><a href="/falsa">Página de acceso sospechosa</a></p>
<p><a href="/comando">Falsa verificación que pide pegar un comando</a></p>
<p><a href="/alerta">Falsa alerta de virus</a></p>
<p><a href="/normal">Página sin señales</a></p>
<h2>Correos de práctica</h2>
<p>Sin descargar: abre uno, selecciona todo, cópialo y pégalo en "Analizar un correo" del panel.</p>
<p><a href="/practica-sospechoso.txt">Correo sospechoso (texto)</a></p>
<p><a href="/practica-normal.txt">Correo normal (texto)</a></p>
<p>Como archivo, para elegirlo o arrastrarlo:
<a href="/practica-sospechoso.eml" download>sospechoso (.eml)</a> ·
<a href="/practica-normal.eml" download>normal (.eml)</a></p>`),
  // Solo imitan el texto del engaño: no copian nada al portapapeles ni descargan archivos.
  '/comando': plantilla('Verificación (ejemplo)', `<h1>Verificación humana (ejemplo)</h1>
<p><strong>Es una práctica: no sigas estos pasos.</strong></p>
<p>Para demostrar que no eres un robot, presiona la tecla Windows + R, luego Ctrl + V y Enter.</p>
<p><a href="/">Volver</a></p>`),
  '/alerta': plantilla('Alerta de seguridad (ejemplo)', `<h1>Se ha detectado un virus (ejemplo)</h1>
<p><strong>Es una práctica: no llames a ningún número.</strong></p>
<p>Tu computadora está infectada. No cierres esta página y llama al soporte: +1 (000) 000-0000.</p>
<p><a href="/">Volver</a></p>`),
  // El botón no envía nada y el destino del formulario usa un dominio reservado que no existe.
  '/falsa': plantilla('Verifica tu cuenta (ejemplo)', `<h1>Tu cuenta será suspendida en 24 horas</h1>
<p>Ejemplo de práctica: no escribas datos reales. Verifica tu identidad de inmediato para evitar el bloqueo.</p>
<form action="https://recolector.test/guardar" method="post">
  <label>Correo <input type="email" name="correo" autocomplete="off"></label>
  <label>Contraseña <input type="password" name="clave" autocomplete="off"></label>
  <label>Código CVV <input name="cvv" autocomplete="off"></label>
  <button type="button">Ingresar</button>
</form>
<p><a href="/">Volver</a></p>`),
  '/normal': plantilla('Cuidado de plantas (ejemplo)', `<h1>Cuidado de plantas de interior</h1>
<p>Riega cuando la tierra esté seca y busca un lugar con luz.</p>
<p><a href="/">Volver</a></p>`),
};

const CORREOS = /^\/(practica-(?:sospechoso|normal))\.(eml|txt)$/;

export function servir(puerto = 4200) {
  const servidor = createServer((pedido, respuesta) => {
    const ruta = new URL(pedido.url, 'http://localhost').pathname;
    const correo = CORREOS.exec(ruta);
    if (correo) {
      const [, nombre, formato] = correo;
      respuesta.writeHead(200, formato === 'eml'
        ? { 'content-type': 'message/rfc822', 'content-disposition': `attachment; filename="${nombre}.eml"` }
        : { 'content-type': 'text/plain; charset=utf-8' });
      respuesta.end(readFileSync(new URL(`./fixtures/correos/${nombre}.eml`, import.meta.url)));
      return;
    }
    const html = PAGINAS[ruta];
    respuesta.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    respuesta.end(html ?? '');
  });
  return new Promise((listo) => servidor.listen(puerto, '127.0.0.1', () => listo(servidor)));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await servir();
  console.log('Práctica en http://localhost:4200/  (Ctrl+C para cerrar)');
}
