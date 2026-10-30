import type { Material, Tema } from '../../cursos/types/contenido.types';

//completado llega con los certificados
export type EstadoMiCurso = 'NO_INICIADO' | 'EN_PROCESO' | 'VENCIDO';

// Bloqueado: se abre al completar los temas anteriores
export type EstadoTema = 'COMPLETADO' | 'DISPONIBLE' | 'BLOQUEADO';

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
  temasCompletados: number;
  // De 0 a 100
  avance: number;
  estado: EstadoMiCurso;
}

export interface TemaDelEmpleado extends Tema {
  estado: EstadoTema;
  //bloqueado: se abre al completar los anteriores del tema.
  //posicionSegundos: donde se quedo en un video; null si no lo ha reproducido
  materiales: (Material & { completado: boolean; bloqueado: boolean; posicionSegundos: number | null })[];
}

export interface MiCursoDetalle extends MiCurso {
  // Solo temas y materiales visibles, en orden, con su avance
  contenido: TemaDelEmpleado[];
}

export interface FiltrosMisCursos {
  page: number;
  limit: number;
  search: string;
  filtro: 'todos' | 'obligatorios' | 'porVencer' | 'enProceso';
}
