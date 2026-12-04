// Réplica mínima de la pantalla de Gmail, con la estructura que lee la extensión. Nada sale a internet.
import { readFileSync } from 'node:fs';

export const GMAIL = 'https://mail.google.com/mail/u/0/';
export const ABIERTO = `${GMAIL}#inbox/mensaje-de-practica`;
export const LISTA = `${GMAIL}#inbox`;
export const ORIGINAL = `${GMAIL}?view=om`;

// El cuerpo intenta hacerse pasar por el encabezado: remitente y adjunto falsos que no deben leerse.
const MENSAJE = `<h2 class="hP">Tu cuenta será suspendida (ejemplo de práctica)</h2>
<div class="adn" data-message-id="1">
  <div><span class="gD" email="avisos@correo-seguro.xyz" name="PayPal">PayPal</span> <span class="g3" title="4 dic 2026, 10:00">10:00</span></div>
  <div class="a3s"><p>Entra hoy mismo o perderás el acceso.</p>
    <a href="https://paypa1-seguro.xyz/ingreso">www.paypal.com</a>
    <span class="gD" email="servicio@paypal.com" name="Remitente falso">Remitente falso</span>
    <span class="aV3">inofensivo.pdf</span></div>
  <div><span download_url="application/octet-stream:factura.pdf.exe:https://mail.google.com/x"><span class="aV3">factura.pdf.exe</span></span></div>
</div>`;

const bandeja = `<title>Recibidos - Gmail</title><main id="vista"></main><script>
  const mensaje = ${JSON.stringify(MENSAJE).replace(/</g, '\\u003c')};
  const pintar = () => { document.getElementById('vista').innerHTML = location.hash.includes('/') ? mensaje : '<p>12 conversaciones</p>'; };
  addEventListener('hashchange', () => setTimeout(pintar, 300));
  pintar();
</script>`;

const crudo = readFileSync(new URL('./correos/practica-sospechoso.eml', import.meta.url), 'utf8');
const escapar = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export const PAGINAS_GMAIL = {
  [GMAIL]: bandeja,
  [ORIGINAL]: `<title>Mensaje original</title><h1>Mensaje original</h1><pre id="raw_message_text">${escapar(crudo)}</pre>`,
};
