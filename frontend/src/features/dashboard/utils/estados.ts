import { Circle, CircleCheck, CircleDashed, type LucideIcon } from 'lucide-react';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra, porcentaje } from './cifras';

export interface Segmento {
  clave: 'sinIniciar' | 'enProceso' | 'completadas';
  etiqueta: string;
  icono: LucideIcon;
  valor: number;
}

export function porcentajeDe(valor: number, total: number): string {
  return cifra(porcentaje({ parte: valor, total }), ' %');
}

export function segmentosDe(estados: ResumenDashboard['estados']): Segmento[] {
  return [
    { clave: 'sinIniciar', etiqueta: 'Sin iniciar', icono: Circle, valor: estados.sinIniciar },
    { clave: 'enProceso', etiqueta: 'En proceso', icono: CircleDashed, valor: estados.enProceso },
    { clave: 'completadas', etiqueta: 'Completadas', icono: CircleCheck, valor: estados.completadas },
  ];
}

