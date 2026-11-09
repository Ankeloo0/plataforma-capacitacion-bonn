import { createHash, randomInt } from 'node:crypto';

//correcta solo si marco exactamente las correctas. Sin responder cuenta como incorrecta
export function esCorrecta(correctas: string[], marcadas: string[]): boolean {
  const marcadasUnicas = new Set(marcadas);
  return marcadasUnicas.size === correctas.length && correctas.every((id) => marcadasUnicas.has(id));
}

//de 0 a 100, redondeada a 2 decimales
export function calificar(preguntas: { correctas: string[]; marcadas: string[] }[]): number {
  if (preguntas.length === 0) return 0;
  const buenas = preguntas.filter((p) => esCorrecta(p.correctas, p.marcadas)).length;
  return Math.round((buenas * 10000) / preguntas.length) / 100;
}

//fisher-yates; devuelve una lista nueva
export function barajar<T>(lista: T[]): T[] {
  const barajada = [...lista];
  for (let i = barajada.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [barajada[i], barajada[j]] = [barajada[j], barajada[i]];
  }
  return barajada;
}

//distinto en cada intento y el mismo al recargar: no hay que guardarlo
export function ordenarOpciones<T extends { id: string }>(opciones: T[], intentoId: string): T[] {
  const clave = (id: string) => createHash('sha256').update(`${intentoId}:${id}`).digest('hex');
  return opciones
    .map((opcion) => ({ opcion, clave: clave(opcion.id) }))
    .sort((a, b) => a.clave.localeCompare(b.clave))
    .map((o) => o.opcion);
}
