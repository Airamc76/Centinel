// Lee el DOM de la pestaña y devuelve un objeto plano. Se inyecta con chrome.scripting.executeScript,
// así que la función debe bastarse a sí misma: no puede usar nada declarado fuera de ella.
//
// La página es hostil: un `<img name="title">` o un `<input name="action">` reemplazan propiedades del
// DOM. Por eso todo se lee con los métodos y accesores de los prototipos.

export function extraerPagina() {
  const MAX = {
    texto: 30000, enlaces: 600, formularios: 40, campos: 200, scripts: 40, largoScript: 20000,
    imagenes: 80, marcos: 60, raices: 100, elementos: 20000, recursos: 250,
  };
  const accesor = (clase, nombre) => Object.getOwnPropertyDescriptor(clase.prototype, nombre).get;
  const leer = (clase, nombre, el) => accesor(clase, nombre).call(el);
  const atributo = (el, nombre) => Element.prototype.getAttribute.call(el, nombre);
  const textoDe = (el) => (el instanceof HTMLElement
    ? leer(HTMLElement, 'innerText', el)
    : leer(Node, 'textContent', el));
  const recortar = (texto, n = 300) => String(texto ?? '').slice(0, n * 4).replace(/\s+/g, ' ').trim().slice(0, n);
  const base = leer(Node, 'baseURI', document);
  const absoluta = (valor) => {
    try {
      return new URL(valor, base).href.slice(0, 2048);
    } catch {
      return '';
    }
  };

  // El documento y los shadow roots abiertos.
  const raices = [document];
  for (let i = 0; i < raices.length && raices.length < MAX.raices; i++) {
    const clase = raices[i] === document ? Document : DocumentFragment;
    const elementos = clase.prototype.querySelectorAll.call(raices[i], '*');
    for (let j = 0; j < elementos.length && j < MAX.elementos; j++) {
      const sombra = leer(Element, 'shadowRoot', elementos[j]);
      if (sombra && raices.length < MAX.raices) raices.push(sombra);
    }
  }
  const todos = (selector, maximo, sirve = () => true) => {
    const lista = [];
    for (const raiz of raices) {
      const clase = raiz === document ? Document : DocumentFragment;
      for (const el of clase.prototype.querySelectorAll.call(raiz, selector)) {
        if (lista.length >= maximo) return lista;
        if (sirve(el)) lista.push(el);
      }
    }
    return lista;
  };
  // Cuando hay demasiados, se toman los primeros y los últimos: rellenar el principio no esconde el resto.
  const extremos = (selector, maximo, sirve) => {
    const lista = todos(selector, MAX.elementos, sirve);
    return lista.length > maximo ? [...lista.slice(0, Math.ceil(maximo / 2)), ...lista.slice(-Math.floor(maximo / 2))] : lista;
  };

  const estaOculto = (el) => {
    const estilo = getComputedStyle(el);
    const caja = Element.prototype.getBoundingClientRect.call(el);
    return estilo.display === 'none' || estilo.visibility === 'hidden' || Number(estilo.opacity) === 0
      || caja.width <= 2 || caja.height <= 2 || caja.right + scrollX <= 0 || caja.bottom + scrollY <= 0;
  };

  const formularios = new Map();
  const describirFormulario = (form) => {
    if (!formularios.has(form)) {
      const botones = Element.prototype.querySelectorAll.call(form, '[formaction]');
      formularios.set(form, {
        accion: atributo(form, 'action') ? absoluta(atributo(form, 'action')) : '',
        accionesDeBotones: Array.from(botones).slice(0, 10).map((b) => absoluta(atributo(b, 'formaction'))),
        campos: [],
      });
    }
    return formularios.get(form);
  };

  // Solo campos de HTML que la persona pueda llenar: una página puede crear un "input" de otra clase
  // para que la lectura falle, o poner cientos de relleno delante del que importa.
  const SIN_DATOS = ['hidden', 'submit', 'button', 'image', 'reset', 'checkbox', 'radio'];
  const tipoDeCampo = (c) => {
    if (c instanceof HTMLTextAreaElement) return 'textarea';
    return c instanceof HTMLInputElement ? leer(HTMLInputElement, 'type', c) : null;
  };
  const sirveComoCampo = (c) => tipoDeCampo(c) !== null && !SIN_DATOS.includes(tipoDeCampo(c));
  const campos = new Set([
    ...todos('input[type="password" i], input[autocomplete^="cc-" i]', MAX.campos, sirveComoCampo),
    ...todos('input, textarea', MAX.campos, sirveComoCampo),
  ]);

  const sueltos = [];
  for (const campo of Array.from(campos).slice(0, MAX.campos)) {
    const tipo = tipoDeCampo(campo);
    const clase = tipo === 'textarea' ? HTMLTextAreaElement : HTMLInputElement;
    const etiquetas = Array.from(leer(clase, 'labels', campo) ?? []).slice(0, 3).map(textoDe);
    const dato = {
      tipo,
      nombre: recortar(`${atributo(campo, 'name') ?? ''} ${atributo(campo, 'id') ?? ''}`, 100),
      pista: recortar([atributo(campo, 'placeholder'), atributo(campo, 'aria-label'), ...etiquetas].join(' '), 200),
      autocompletar: recortar(atributo(campo, 'autocomplete'), 60),
    };
    const form = leer(clase, 'form', campo);
    if (!form) sueltos.push(dato);
    else if (formularios.size < MAX.formularios || formularios.has(form)) describirFormulario(form).campos.push(dato);
  }

  // Terceros de los que se carga contenido. Solo se guarda el origen, nunca la ruta ni los parámetros.
  const recursos = new Map();
  const anotar = (direccion, tipo) => {
    if (!direccion || recursos.size >= MAX.recursos) return;
    try {
      const u = new URL(direccion, base);
      if (!/^https?:$/.test(u.protocol) || u.hostname === location.hostname) return;
      recursos.set(`${tipo} ${u.hostname}`, { url: `${u.origin}/`, tipo });
    } catch {
      // Una dirección mal escrita no es un recurso.
    }
  };
  for (const s of todos('script[src]', 300)) anotar(atributo(s, 'src'), 'script');
  // Incluye lo que los scripts cargaron después, que no siempre queda en el documento.
  const TIPOS = { script: 'script', iframe: 'marco', xmlhttprequest: 'pedido', fetch: 'pedido', beacon: 'pedido' };
  for (const r of performance.getEntriesByType('resource')) anotar(r.name, TIPOS[r.initiatorType] ?? 'otro');

  // Se usan los accesores del documento: un "body" o un "title" de otra clase no reemplazan a los reales.
  const cuerpo = leer(Document, 'body', document);
  const raiz = leer(Document, 'documentElement', document);
  // Se lee desde la raíz, porque lo que se cuelga fuera del cuerpo también se ve.
  // De una página muy larga se guarda el principio y el final: las ventanas superpuestas suelen ir al final.
  const completo = raiz ? String(textoDe(raiz)).slice(0, 400000).replace(/\s+/g, ' ').trim() : '';
  const visible = completo.length > MAX.texto
    ? `${completo.slice(0, MAX.texto - 6000)} ${completo.slice(-5999)}` : completo;

  return {
    url: location.href,
    tipo: leer(Document, 'contentType', document),
    titulo: recortar(leer(Document, 'title', document)),
    encabezados: todos('h1, h2', 20).map((h) => recortar(textoDe(h), 200)),
    texto: visible,
    formularios: [...formularios.values()],
    camposSueltos: sueltos,
    enlaces: extremos('a[href], area[href]', MAX.enlaces).map((a) => ({
      texto: recortar(textoDe(a), 200),
      href: absoluta(atributo(a, 'href')),
      descarga: atributo(a, 'download') !== null,
    })),
    imagenes: todos('img', MAX.imagenes).map((img) => ({
      src: absoluta(atributo(img, 'src') ?? ''),
      alt: recortar(atributo(img, 'alt'), 100),
      ancho: Math.round(Element.prototype.getBoundingClientRect.call(img).width),
    })),
    iconos: todos('link[rel~="icon" i], link[rel="apple-touch-icon" i]', 10)
      .map((l) => absoluta(atributo(l, 'href') ?? '')),
    marcos: extremos('iframe', MAX.marcos).map((f) => ({
      src: atributo(f, 'src') ? absoluta(atributo(f, 'src')) : '',
      oculto: estaOculto(f),
    })),
    scripts: extremos('script:not([src])', MAX.scripts, (s) => !/json|template|importmap/i.test(atributo(s, 'type') ?? ''))
      .map((s) => leer(Node, 'textContent', s).slice(0, MAX.largoScript)),
    recursos: [...recursos.values()],
    manejadores: [raiz, cuerpo].filter(Boolean).flatMap((el) => ['oncontextmenu', 'onselectstart']
      .filter((n) => atributo(el, n) !== null)
      .map((n) => ({ evento: n.slice(2), codigo: recortar(atributo(el, n), 200) }))),
    refrescos: todos('meta[http-equiv="refresh" i]', 5).map((m) => recortar(atributo(m, 'content'), 600)),
  };
}

/**
 * Texto visible de los enlaces que apuntan a `href`. También se inyecta, así que se basta a sí misma.
 * Prefiere el que parece una dirección, que es el que puede estar engañando.
 */
export function textoDelEnlace(href) {
  const base = Object.getOwnPropertyDescriptor(Node.prototype, 'baseURI').get.call(document);
  const textos = [];
  for (const a of Document.prototype.querySelectorAll.call(document, 'a[href], area[href]')) {
    try {
      if (new URL(Element.prototype.getAttribute.call(a, 'href'), base).href !== href) continue;
    } catch {
      continue;
    }
    const texto = String(a instanceof HTMLElement ? a.innerText : '').trim().slice(0, 200);
    if (texto) textos.push(texto);
    if (textos.length >= 20) break;
  }
  return textos.find((t) => /^\S+\.\S+$/.test(t)) ?? textos[0] ?? '';
}
