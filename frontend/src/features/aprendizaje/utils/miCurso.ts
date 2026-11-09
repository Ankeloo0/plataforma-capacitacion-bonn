import { Circle, CircleAlert, CircleCheck, CircleDashed, type LucideIcon } from 'lucide-react';
import type { TonoChip } from '../../../components/ui/Chip';
import { fecha } from '../../../utils/formato';
import type { EstadoMiCurso, MiCurso } from '../types/aprendizaje.types';

//el mismo estado en tarjetas, tablas y fichas
export const ESTADO_MI_CURSO: Record<EstadoMiCurso, { etiqueta: string; tono: TonoChip; icono: LucideIcon }> = {
  NO_INICIADO: { etiqueta: 'Sin iniciar', tono: 'neutro', icono: Circle },
  EN_PROCESO: { etiqueta: 'En proceso', tono: 'info', icono: CircleDashed },
  VENCIDO: { etiqueta: 'Vencido', tono: 'critico', icono: CircleAlert },
  COMPLETADO: { etiqueta: 'Completado', tono: 'exito', icono: CircleCheck },
};

// Texto del enlace al curso
export function accionDelCurso(curso: MiCurso): string {
  if (curso.estado === 'COMPLETADO') return 'Ver curso';
  return curso.avance > 0 ? 'Continuar' : 'Iniciar';
}

// Lo que se dice al pie: el certificado, lo que falta o cuando se asigno
export function resumenDelCurso(curso: MiCurso): string {
  if (curso.estado === 'COMPLETADO') return 'Certificado en Mis certificados';
  if (curso.avance > 0) {
    const pendientes = curso.temas - curso.temasCompletados;
    if (pendientes === 0) return 'Todos los temas completados';
    return `${pendientes} de ${curso.temas} ${curso.temas === 1 ? 'tema pendiente' : 'temas pendientes'}`;
  }
  return curso.asignadoEn ? `Asignado el ${fecha(curso.asignadoEn)}` : 'Asignado';
}

//completado: ya no le corre el plazo
export function fechaLimiteVigente(curso: MiCurso): string | null {
  return curso.estado === 'COMPLETADO' ? null : curso.fechaLimite;
}
