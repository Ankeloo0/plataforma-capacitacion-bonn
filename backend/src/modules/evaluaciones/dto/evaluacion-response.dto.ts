import type { Evaluacion } from '../entities/evaluacion.entity.js';
import type { Opcion } from '../entities/opcion.entity.js';
import type { Pregunta, TipoPregunta } from '../entities/pregunta.entity.js';

export class OpcionResponseDto {
  id: string;
  texto: string;
  esCorrecta: boolean;

  static desde(opcion: Opcion): OpcionResponseDto {
    return { id: opcion.id, texto: opcion.texto, esCorrecta: opcion.esCorrecta };
  }
}

export class PreguntaResponseDto {
  id: string;
  evaluacionId: string;
  tipo: TipoPregunta;
  enunciado: string;
  activo: boolean;
  //ya salio en algun intento: no se edita ni se elimina, se desactiva y se crea otra
  enUso: boolean;
  actualizadoEn: string;
  // En el orden del editor
  opciones: OpcionResponseDto[];

  static desde(pregunta: Pregunta, enUso: boolean): PreguntaResponseDto {
    return {
      id: pregunta.id,
      evaluacionId: pregunta.evaluacionId,
      tipo: pregunta.tipo,
      enunciado: pregunta.enunciado,
      activo: pregunta.activo,
      enUso,
      actualizadoEn: pregunta.actualizadoEn.toISOString(),
      opciones: (pregunta.opciones ?? []).map((o) => OpcionResponseDto.desde(o)),
    };
  }
}

// Lo que muestra el plan de estudios de cada evaluacion
export class EvaluacionResumenDto {
  id: string;
  cursoId: string;
  // null = la evaluacion final
  temaId: string | null;
  titulo: string;
  tiempoLimiteMinutos: number | null;
  maxIntentos: number | null;
  preguntasPorIntento: number | null;
  preguntasActivas: number;
  actualizadoEn: string;

  static desde(evaluacion: Evaluacion, cursoId: string, preguntasActivas: number): EvaluacionResumenDto {
    return {
      id: evaluacion.id,
      cursoId,
      temaId: evaluacion.temaId,
      titulo: evaluacion.titulo,
      tiempoLimiteMinutos: evaluacion.tiempoLimiteMinutos,
      maxIntentos: evaluacion.maxIntentos,
      preguntasPorIntento: evaluacion.preguntasPorIntento,
      preguntasActivas,
      actualizadoEn: evaluacion.actualizadoEn.toISOString(),
    };
  }
}

// El editor: sus datos y todas sus preguntas, incluidas las desactivadas
export class EvaluacionResponseDto extends EvaluacionResumenDto {
  instrucciones: string | null;
  preguntas: PreguntaResponseDto[];

  static conPreguntas(evaluacion: Evaluacion, cursoId: string, preguntas: Pregunta[], usadas: Set<string>): EvaluacionResponseDto {
    return Object.assign(EvaluacionResumenDto.desde(evaluacion, cursoId, preguntas.filter((p) => p.activo).length), {
      instrucciones: evaluacion.instrucciones,
      preguntas: preguntas.map((p) => PreguntaResponseDto.desde(p, usadas.has(p.id))),
    });
  }
}
