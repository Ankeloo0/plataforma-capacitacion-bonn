import type { DefinicionReporte } from '../types/reportes.types';

//los 9 reportes y los filtros que usa cada uno (los mismos que acepta la api)
export const REPORTES: DefinicionReporte[] = [
  {
    tipo: 'ejecutivo',
    titulo: 'Dashboard ejecutivo',
    descripcion: 'Indicadores, desglose, tendencia de 12 meses y las listas para actuar.',
    filtros: ['periodo', 'area', 'puesto', 'curso'],
  },
  {
    tipo: 'avance-empleados',
    titulo: 'Avance por empleado',
    descripcion: 'Cursos asignados, completados, en proceso, sin iniciar y vencidos de cada empleado activo.',
    filtros: ['area', 'puesto', 'curso'],
  },
  {
    tipo: 'avance-areas',
    titulo: 'Avance por área',
    descripcion: 'Participación, cumplimiento, certificados y calificaciones de cada área.',
    filtros: ['periodo', 'curso'],
  },
  {
    tipo: 'evaluaciones',
    titulo: 'Resultados de evaluaciones',
    descripcion: 'Cada intento presentado en el periodo, con su calificación y resultado.',
    filtros: ['periodo', 'area', 'puesto', 'curso', 'bajas'],
  },
  {
    tipo: 'cursos-completados',
    titulo: 'Cursos completados',
    descripcion: 'Finalización de cada curso y certificados emitidos en el periodo.',
    filtros: ['periodo', 'area', 'puesto', 'curso'],
  },
  {
    tipo: 'pendientes',
    titulo: 'Cursos pendientes y vencidos',
    descripcion: 'Cada curso sin completar, primero los vencidos con sus días de atraso.',
    filtros: ['area', 'puesto', 'curso'],
  },
  {
    tipo: 'certificados',
    titulo: 'Certificados emitidos',
    descripcion: 'Folio, empleado, curso, fecha y horas de cada certificado del periodo.',
    filtros: ['periodo', 'area', 'puesto', 'curso', 'bajas'],
  },
  {
    tipo: 'historial-empleado',
    titulo: 'Historial de un empleado',
    descripcion: 'Sus cursos, evaluaciones y certificados, también si ya está dado de baja.',
    filtros: ['empleado'],
  },
  {
    tipo: 'comparativo',
    titulo: 'Comparativo',
    descripcion: 'Empresas, marcas o sucursales lado a lado, con los mismos indicadores.',
    filtros: ['periodo', 'curso', 'nivel'],
    soloSuperusuario: true,
  },
];

export function reportesDisponibles(esSuperusuario: boolean): DefinicionReporte[] {
  return REPORTES.filter((r) => esSuperusuario || !r.soloSuperusuario);
}
