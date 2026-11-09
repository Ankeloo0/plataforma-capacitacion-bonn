import type { Atajo, Periodo } from '../types/dashboard.types';

export const ATAJOS: { valor: Atajo; etiqueta: string }[] = [
  { valor: 'mes', etiqueta: 'Este mes' },
  { valor: 'mes-anterior', etiqueta: 'Mes anterior' },
  { valor: 'tres-meses', etiqueta: 'Últimos 3 meses' },
  { valor: 'ano', etiqueta: 'Este año' },
  { valor: 'rango', etiqueta: 'Rango de fechas' },
];

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function texto(anio: number, mes: number, dia: number): string {
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

//hoy en la hora del navegador, sin pasar por UTC
export function hoy(ahora = new Date()): string {
  return texto(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
}

export function esFecha(valor: string): boolean {
  return FECHA.test(valor) && !Number.isNaN(Date.parse(`${valor}T00:00:00Z`));
}

//un rango incompleto o al reves vuelve al mes en curso
export function periodoDeAtajo(atajo: Atajo, dia: string, rango: { desde: string; hasta: string }): Periodo {
  const [anio, mes] = dia.split('-').map(Number);
  const inicioDeMes = (meses: number) => {
    const fecha = new Date(Date.UTC(anio, mes - 1 - meses, 1));
    return texto(fecha.getUTCFullYear(), fecha.getUTCMonth(), 1);
  };
  switch (atajo) {
    case 'mes-anterior': {
      const fin = new Date(Date.UTC(anio, mes - 1, 0));
      return { desde: inicioDeMes(1), hasta: texto(fin.getUTCFullYear(), fin.getUTCMonth(), fin.getUTCDate()) };
    }
    case 'tres-meses':
      return { desde: inicioDeMes(2), hasta: dia };
    case 'ano':
      return { desde: `${anio}-01-01`, hasta: dia };
    case 'rango':
      if (esFecha(rango.desde) && esFecha(rango.hasta) && rango.desde <= rango.hasta) return { desde: rango.desde, hasta: rango.hasta };
      return { desde: inicioDeMes(0), hasta: dia };
    default:
      return { desde: inicioDeMes(0), hasta: dia };
  }
}

//"1–9 nov 2026", "1 sep – 31 oct 2026" o "1 dic 2025 – 9 ene 2026"
export function textoPeriodo({ desde, hasta }: Periodo): string {
  const [a1, m1, d1] = desde.split('-').map(Number);
  const [a2, m2, d2] = hasta.split('-').map(Number);
  if (desde === hasta) return `${d1} ${MESES[m1 - 1]} ${a1}`;
  if (a1 === a2 && m1 === m2) return `${d1}–${d2} ${MESES[m1 - 1]} ${a1}`;
  if (a1 === a2) return `${d1} ${MESES[m1 - 1]} – ${d2} ${MESES[m2 - 1]} ${a1}`;
  return `${d1} ${MESES[m1 - 1]} ${a1} – ${d2} ${MESES[m2 - 1]} ${a2}`;
}

//"nov 2026" para el eje de la tendencia (AAAA-MM)
export function textoMes(mes: string, conAnio = true): string {
  const [anio, numero] = mes.split('-').map(Number);
  return conAnio ? `${MESES[numero - 1]} ${anio}` : MESES[numero - 1];
}
