import type { Material, Tema } from '../../cursos/types/contenido.types';
import type { EstadoEvaluacion } from '../../evaluaciones/types/intentos.types';

//completado: tiene certificado
export type EstadoMiCurso = 'NO_INICIADO' | 'EN_PROCESO' | 'VENCIDO' | 'COMPLETADO';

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

export interface EvaluacionDelCurso {
  id: string;
  titulo: string;
  estado: EstadoEvaluacion;
  tiempoLimiteMinutos: number | null;
  preguntas: number;
  //null = ilimitados
  intentosRestantes: number | null;
  //la del ultimo intento calificado
  calificacion: number | null;
}

export interface TemaDelEmpleado extends Tema {
  estado: EstadoTema;
  //null si el tema no tiene evaluacion que se pueda presentar
  evaluacion: EvaluacionDelCurso | null;
  //bloqueado: se abre al completar los anteriores del tema.
  //posicionSegundos: donde se quedo en un video; null si no lo ha reproducido
  materiales: (Material & { completado: boolean; bloqueado: boolean; posicionSegundos: number | null })[];
}

export interface MiCursoDetalle extends MiCurso {
  // Solo temas y materiales visibles, en orden, con su avance
  contenido: TemaDelEmpleado[];
  evaluacionFinal: EvaluacionDelCurso | null;
}

export interface FiltrosMisCursos {
  page: number;
  limit: number;
  search: string;
  filtro: 'todos' | 'obligatorios' | 'porVencer' | 'enProceso' | 'completados';
}

// Resumen del empleado (GET /mis-cursos/resumen y /empleados/:id/resumen)
export interface ResumenEmpleado {
  obligatorios: number;
  obligatoriosPendientes: number;
  //el obligatorio pendiente que vence antes, aunque ya haya vencido
  proximoVencimiento: { fecha: string; vencido: boolean } | null;
  //por estado, a hoy: sin iniciar + en proceso + vencidos + completados = asignados
  asignados: number;
  sinIniciar: number;
  enProceso: number;
  vencidos: number;
  completados: number;
  porVencer: number;
  certificados: number;
  horas: number;
}
