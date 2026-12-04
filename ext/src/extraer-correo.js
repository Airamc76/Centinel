// Lee el mensaje que la persona tiene abierto en Gmail, sin descargarlo. Se inyecta con
// chrome.scripting.executeScript, así que la función debe bastarse a sí misma.
//
// El cuerpo del correo es contenido hostil: el remitente, el asunto y los adjuntos solo se toman de
// fuera de él, y todo se lee con los métodos de los prototipos.

export function extraerCorreoAbierto() {
  if (location.hostname !== 'mail.google.com') return null;
  const todos = (raiz, selector) => Array.from((raiz === document ? Document : Element).prototype.querySelectorAll.call(raiz, selector));
  const atributo = (el, nombre) => Element.prototype.getAttribute.call(el, nombre) ?? '';
  const textoDe = (el) => String((el instanceof HTMLElement ? el.innerText : el.textContent) ?? '');
  const recortar = (texto, n = 300) => String(texto).slice(0, n * 4).replace(/\s+/g, ' ').trim().slice(0, n);
  const aLaVista = (el) => Element.prototype.getClientRects.call(el).length > 0;
  const url = location.href;

  // "Mostrar original": el mensaje completo, con sus cabeceras, como texto.
  if (new URLSearchParams(location.search).get('view') === 'om') {
    const original = todos(document, 'pre')
      .map((pre) => String(pre.textContent ?? ''))
      .find((t) => /^(from|received|delivered-to|return-path|mime-version|message-id|subject):/im.test(t.slice(0, 20000)));
    return { url, original: original ? original.trimStart().slice(0, 10 * 1024 * 1024) : null };
  }

  // De una conversación se toma el último mensaje desplegado que esté a la vista.
  const mensaje = todos(document, 'div.adn')
    .filter((m) => !m.closest('.a3s') && aLaVista(m) && todos(m, '.a3s').length > 0)
    .at(-1);
  if (!mensaje) return { url, mensaje: null };
  const cuerpo = todos(mensaje, '.a3s')[0];
  const fueraDelCuerpo = (selector) => todos(mensaje, selector).filter((el) => !el.closest('.a3s'));

  const remitente = fueraDelCuerpo('.gD[email]')[0];
  const fecha = fueraDelCuerpo('.g3')[0];
  const asunto = todos(document, 'h2.hP').find((h) => !h.closest('.a3s') && aLaVista(h));
  const adjuntos = [
    // "tipo:nombre:dirección"
    ...fueraDelCuerpo('[download_url]').map((el) => atributo(el, 'download_url').split(':')[1] ?? ''),
    ...fueraDelCuerpo('.aV3').map(textoDe),
  ].map((nombre) => recortar(nombre, 200)).filter(Boolean);

  return {
    url,
    mensaje: {
      asunto: asunto ? recortar(textoDe(asunto)) : '',
      de: remitente
        ? { nombre: recortar(atributo(remitente, 'name') || textoDe(remitente), 200), direccion: recortar(atributo(remitente, 'email'), 320) }
        : { nombre: '', direccion: '' },
      fecha: fecha ? recortar(atributo(fecha, 'title') || textoDe(fecha), 100) : '',
      texto: textoDe(cuerpo).slice(0, 200000),
      enlaces: todos(cuerpo, 'a[href], area[href]').slice(0, 300).map((a) => ({
        texto: recortar(textoDe(a), 200),
        href: atributo(a, 'href').trim().slice(0, 2048),
      })),
      pideContrasena: todos(cuerpo, 'input').some((i) => atributo(i, 'type').toLowerCase() === 'password'),
      adjuntos: [...new Set(adjuntos)].slice(0, 50),
    },
  };
}
