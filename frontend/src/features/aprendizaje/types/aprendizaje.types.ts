import type { Tema } from '../../cursos/types/contenido.types';

//el avance llega con el registro de materiales completados
export type EstadoMiCurso = 'NO_INICIADO' | 'VENCIDO';

export interface MiCurso {
  id: string;
  titulo: string;
  descripcion: string | null;
  // null = portada generica
  portadaUrl: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  // La que vale para el empleado: la fija del curso o la de su asignacion
  fechaLimite: string | null;
  asignadoEn: string | null;
  temas: number;
  estado: EstadoMiCurso;
}

export interface MiCursoDetalle extends MiCurso {
  // Solo temas y materiales visibles, en orden
  contenido: Tema[];
}

export interface FiltrosMisCursos {
  page: number;
  limit: number;
  search: string;
  filtro: 'todos' | 'obligatorios' | 'porVencer';
}
