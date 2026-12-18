import type { ReferenciaCertificado } from '../../certificados/types/certificados.types';
import type { TipoPregunta } from './evaluaciones.types';

export type EstadoEvaluacion = 'BLOQUEADA' | 'DISPONIBLE' | 'EN_CURSO' | 'APROBADA' | 'AGOTADA';

//antes de empezar; sin preguntas
export interface MiEvaluacion {
  id: string;
  cursoId: string;
  tituloCurso: string;
  //null = la evaluacion final
  temaId: string | null;
  titulo: string;
  instrucciones: string | null;
  tiempoLimiteMinutos: number | null;
  preguntas: number;
  calificacionMinima: number;
  estado: EstadoEvaluacion;
  //null = ilimitados
  intentosRestantes: number | null;
  ultimaCalificacion: number | null;
  //solo en la evaluacion final aprobada
  certificado: ReferenciaCertificado | null;
}

export interface ResultadoIntento {
  calificacion: number;
  aprobado: boolean;
  calificacionMinima: number;
  //null = ilimitados
  intentosRestantes: number | null;
  esFinal: boolean;
  cursoId: string;
  //solo al aprobar la evaluacion final
  certificado: ReferenciaCertificado | null;
}

export interface PreguntaDelIntento {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  opciones: { id: string; texto: string }[];
  marcadas: string[];
}

export interface Intento {
  id: string;
  evaluacionId: string;
  cursoId: string;
  titulo: string;
  numero: number;
  //null = sin tiempo limite
  segundosRestantes: number | null;
  preguntas: PreguntaDelIntento[];
  //null mientras esta abierto
  resultado: ResultadoIntento | null;
}

export interface IntentoDelHistorial {
  id: string;
  evaluacion: string;
  //null = la evaluacion final
  tema: string | null;
  curso: string;
  numero: number;
  iniciadoEn: string;
  //null = sin enviar; tampoco tiene calificacion
  finalizadoEn: string | null;
  calificacion: number | null;
  aprobado: boolean | null;
}

export interface EvaluacionAgotada {
  evaluacionId: string;
  titulo: string;
  //null = la evaluacion final
  tema: string | null;
  cursoId: string;
  curso: string;
  usados: number;
  ultimaCalificacion: number | null;
}
