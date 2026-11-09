import type { Proporcion } from '../types/dashboard.types';

const numero = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });

//sin denominador no hay porcentaje: se muestra "—", nunca 0 % ni 100 %
export function porcentaje(p: Proporcion): number | null {
  return p.total === 0 ? null : Math.round((p.parte / p.total) * 1000) / 10;
}

export function cifra(valor: number | null, unidad = ''): string {
  if (valor === null) return '—';
  return `${numero.format(valor)}${unidad}`;
}

//"1 empleado", "3 empleados"
export function plural(n: number, uno: string, varios: string): string {
  return `${cifra(n)} ${n === 1 ? uno : varios}`;
}

export type Direccion = 'mejora' | 'empeora' | 'igual';

export interface Comparacion {
  direccion: Direccion;
  texto: string;
}

//todo lo que se compara sube cuando mejora. Los porcentajes se comparan en puntos
export function comparar(actual: number | null, anterior: number | null, unidad: string, contra: string): Comparacion | null {
  if (actual === null || anterior === null) return null;
  const diferencia = Math.round((actual - anterior) * 10) / 10;
  if (diferencia === 0) return { direccion: 'igual', texto: `Sin cambio vs. ${contra}` };
  const signo = diferencia > 0 ? '+' : '−';
  return {
    direccion: diferencia > 0 ? 'mejora' : 'empeora',
    texto: `${signo}${numero.format(Math.abs(diferencia))}${unidad} vs. ${contra}`,
  };
}
