import type { Periodo } from './dto/dashboard.dto.js';

//fechas AAAA-MM-DD sin hora: se opera en UTC para que el cambio de horario no mueva el dia
function aFecha(texto: string): Date {
  return new Date(`${texto}T00:00:00Z`);
}

function aTexto(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function sumarDias(texto: string, dias: number): string {
  const fecha = aFecha(texto);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return aTexto(fecha);
}

function diasDelMes(anio: number, mes: number): number {
  return new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
}

function esFinDeMes(texto: string): boolean {
  const f = aFecha(texto);
  return f.getUTCDate() === diasDelMes(f.getUTCFullYear(), f.getUTCMonth());
}

//mueve una fecha `meses` hacia atras; si ese mes es mas corto, queda en su ultimo dia
function restarMeses(texto: string, meses: number, alFinDeMes: boolean): string {
  const f = aFecha(texto);
  const destino = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() - meses, 1));
  const ultimo = diasDelMes(destino.getUTCFullYear(), destino.getUTCMonth());
  destino.setUTCDate(alFinDeMes ? ultimo : Math.min(f.getUTCDate(), ultimo));
  return aTexto(destino);
}

export function diasEntre(periodo: Periodo): number {
  return Math.round((aFecha(periodo.hasta).getTime() - aFecha(periodo.desde).getTime()) / 86_400_000) + 1;
}

//hoy en la zona de la plataforma
export function hoyEn(zonaHoraria: string, ahora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zonaHoraria, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora);
}

export function mesEnCurso(hoy: string): Periodo {
  return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy };
}

//el periodo con el que se compara. Si empieza el dia 1, se recorre por meses completos:
//noviembre 1 a 9 se compara con octubre 1 a 9, y octubre completo con septiembre completo.
//el ano en curso (del 1 de enero, mas de tres meses y sin cambiar de ano) con el mismo tramo del ano anterior.
//si no empieza el dia 1, se toma el mismo numero de dias justo antes
export function periodoAnterior(periodo: Periodo): Periodo {
  const inicio = aFecha(periodo.desde);
  if (inicio.getUTCDate() === 1) {
    const fin = aFecha(periodo.hasta);
    const mesesDelPeriodo = (fin.getUTCFullYear() - inicio.getUTCFullYear()) * 12 + (fin.getUTCMonth() - inicio.getUTCMonth()) + 1;
    const anoEnCurso = inicio.getUTCMonth() === 0 && fin.getUTCFullYear() === inicio.getUTCFullYear() && mesesDelPeriodo > 3;
    const meses = anoEnCurso ? 12 : mesesDelPeriodo;
    return {
      desde: restarMeses(periodo.desde, meses, false),
      hasta: restarMeses(periodo.hasta, meses, esFinDeMes(periodo.hasta)),
    };
  }
  const dias = diasEntre(periodo);
  return { desde: sumarDias(periodo.desde, -dias), hasta: sumarDias(periodo.desde, -1) };
}
