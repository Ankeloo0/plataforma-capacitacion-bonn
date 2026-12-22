export const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

//sin acentos ni mayusculas; sin texto, todo coincide
export function coincide(texto: string, buscado: string): boolean {
  const limpio = normalizar(buscado.trim());
  return !limpio || normalizar(texto).includes(limpio);
}
