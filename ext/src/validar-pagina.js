// Lo que llega desde la página es no confiable: se reconstruye campo por campo, con tipos y topes.

const texto = (v, n = 300) => (typeof v === 'string' ? v.slice(0, n) : '');
const lista = (v, n, f) => (Array.isArray(v) ? v.slice(0, n).map(f) : []);
const objeto = (v) => (v && typeof v === 'object' ? v : {});

const campo = (v) => {
  const c = objeto(v);
  return {
    tipo: texto(c.tipo, 30).toLowerCase(),
    nombre: texto(c.nombre, 100),
    pista: texto(c.pista, 200),
    autocompletar: texto(c.autocompletar, 60).toLowerCase(),
  };
};

/** Devuelve la página con la forma esperada, o null si ni siquiera tiene una URL. */
export function validarPagina(crudo) {
  const p = objeto(crudo);
  if (typeof p.url !== 'string') return null;
  return {
    url: p.url.slice(0, 8192),
    tipo: texto(p.tipo, 100),
    titulo: texto(p.titulo),
    encabezados: lista(p.encabezados, 20, (v) => texto(v, 200)),
    texto: texto(p.texto, 30000),
    formularios: lista(p.formularios, 40, (v) => {
      const f = objeto(v);
      return {
        accion: texto(f.accion, 2048),
        accionesDeBotones: lista(f.accionesDeBotones, 10, (a) => texto(a, 2048)),
        campos: lista(f.campos, 200, campo),
      };
    }),
    camposSueltos: lista(p.camposSueltos, 200, campo),
    enlaces: lista(p.enlaces, 600, (v) => {
      const a = objeto(v);
      return { texto: texto(a.texto, 200), href: texto(a.href, 2048), descarga: a.descarga === true };
    }),
    imagenes: lista(p.imagenes, 80, (v) => {
      const i = objeto(v);
      return { src: texto(i.src, 2048), alt: texto(i.alt, 100), ancho: Number(i.ancho) || 0 };
    }),
    iconos: lista(p.iconos, 10, (v) => texto(v, 2048)),
    marcos: lista(p.marcos, 60, (v) => {
      const m = objeto(v);
      return { src: texto(m.src, 2048), oculto: m.oculto === true };
    }),
    scripts: lista(p.scripts, 40, (v) => texto(v, 20000)),
    recursos: lista(p.recursos, 250, (v) => {
      const r = objeto(v);
      return { url: texto(r.url, 300), tipo: texto(r.tipo, 10) };
    }),
    manejadores: lista(p.manejadores, 10, (v) => {
      const m = objeto(v);
      return { evento: texto(m.evento, 30), codigo: texto(m.codigo, 200) };
    }),
    refrescos: lista(p.refrescos, 5, (v) => texto(v, 600)),
  };
}
