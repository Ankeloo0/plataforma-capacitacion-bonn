export type TipoPregunta = 'UNICA' | 'MULTIPLE';

export interface Opcion {
  id: string;
  texto: string;
  esCorrecta: boolean;
}

export interface Pregunta {
  id: string;
  evaluacionId: string;
  tipo: TipoPregunta;
  enunciado: string;
  // false = desactivada: deja de salir en los intentos nuevos
  activo: boolean;
  //ya salio en algun intento: no se edita ni se elimina, se desactiva y se crea otra
  enUso: boolean;
  actualizadoEn: string;
  // En el orden del editor; al empleado le salen revueltas
  opciones: Opcion[];
}

// Lo que muestra el plan de estudios
export interface EvaluacionResumen {
  id: string;
  cursoId: string;
  // null = la evaluacion final
  temaId: string | null;
  titulo: string;
  // null = sin limite
  tiempoLimiteMinutos: number | null;
  maxIntentos: number | null;
  // null = todas las preguntas activas
  preguntasPorIntento: number | null;
  preguntasActivas: number;
  actualizadoEn: string;
}

export interface Evaluacion extends EvaluacionResumen {
  instrucciones: string | null;
  // Incluidas las desactivadas
  preguntas: Pregunta[];
}

export interface DatosEvaluacion {
  titulo: string;
  instrucciones: string | null;
  tiempoLimiteMinutos: number | null;
  maxIntentos: number | null;
  preguntasPorIntento: number | null;
}

export interface DatosPregunta {
  tipo: TipoPregunta;
  enunciado: string;
  opciones: { texto: string; esCorrecta: boolean }[];
}
