// Lectura de respuestas de terceros con un tope.

/** Lee por partes y corta al pasar `maximo` bytes: quien publica no decide cuánta memoria se usa. */
export async function textoAcotado(respuesta, maximo) {
  const lector = respuesta.body.getReader();
  const decodificador = new TextDecoder();
  const trozos = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.length;
    if (total > maximo) {
      await lector.cancel();
      throw new Error('la respuesta es demasiado grande');
    }
    trozos.push(decodificador.decode(value, { stream: true }));
  }
  trozos.push(decodificador.decode());
  return trozos.join('');
}
