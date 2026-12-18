import type { EstadoEvaluacion, EvaluacionConEstado } from '../../aprendizaje/avance.js';
import type { ReferenciaCertificado } from '../../certificados/certificados.repository.js';
import type { TipoPregunta } from '../entities/pregunta.entity.js';
import type { DatosPresentacion, Intento, IntentoDelHistorial, PreguntaDelIntento } from '../intentos.repository.js';

//antes de empezar: lo que necesita saber y si puede presentarla
export class MiEvaluacionResponseDto {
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
  //la del ultimo intento calificado
  ultimaCalificacion: number | null;
  //solo en la evaluacion final aprobada
  certificado: ReferenciaCertificado | null;

  static desde(e: EvaluacionConEstado, cursoId: string, datos: DatosPresentacion, certificado: ReferenciaCertificado | null): MiEvaluacionResponseDto {
    return {
      id: e.id,
      cursoId,
      tituloCurso: datos.tituloCurso,
      temaId: e.temaId,
      titulo: e.titulo,
      instrucciones: datos.instrucciones,
      tiempoLimiteMinutos: e.tiempoLimiteMinutos,
      preguntas: e.preguntas,
      calificacionMinima: datos.calificacionMinima,
      estado: e.estado,
      intentosRestantes: e.intentosRestantes,
      ultimaCalificacion: e.ultimaCalificacion,
      certificado,
    };
  }
}

//solo la calificacion y si aprobo: mostrar las correctas facilitaria los siguientes intentos
export class ResultadoIntentoDto {
  calificacion: number;
  aprobado: boolean;
  calificacionMinima: number;
  //null = ilimitados
  intentosRestantes: number | null;
  esFinal: boolean;
  cursoId: string;
  //solo al aprobar la evaluacion final
  certificado: ReferenciaCertificado | null;

  static desde(intento: Intento, intentosRestantes: number | null, certificado: ReferenciaCertificado | null): ResultadoIntentoDto {
    return {
      calificacion: intento.calificacion!,
      aprobado: intento.aprobado!,
      calificacionMinima: intento.calificacionMinima,
      intentosRestantes,
      esFinal: intento.temaId === null,
      cursoId: intento.cursoId,
      certificado,
    };
  }
}

export class OpcionDelIntentoDto {
  id: string;
  texto: string;
}

export class PreguntaDelIntentoDto {
  id: string;
  tipo: TipoPregunta;
  enunciado: string;
  //sin decir cual es correcta
  opciones: OpcionDelIntentoDto[];
  marcadas: string[];
}

export class IntentoResponseDto {
  id: string;
  evaluacionId: string;
  cursoId: string;
  titulo: string;
  numero: number;
  //null = sin tiempo limite
  segundosRestantes: number | null;
  //vacias si ya se califico
  preguntas: PreguntaDelIntentoDto[];
  //null mientras esta abierto
  resultado: ResultadoIntentoDto | null;

  static abierto(intento: Intento, preguntas: PreguntaDelIntento[]): IntentoResponseDto {
    return { ...IntentoResponseDto.base(intento), preguntas, resultado: null };
  }

  static finalizado(intento: Intento, resultado: ResultadoIntentoDto): IntentoResponseDto {
    return { ...IntentoResponseDto.base(intento), segundosRestantes: null, preguntas: [], resultado };
  }

  private static base(intento: Intento) {
    return {
      id: intento.id,
      evaluacionId: intento.evaluacionId,
      cursoId: intento.cursoId,
      titulo: intento.titulo,
      numero: intento.numero,
      segundosRestantes: intento.segundosRestantes,
    };
  }
}

export class IntentoDelHistorialDto {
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

  static desde(i: IntentoDelHistorial): IntentoDelHistorialDto {
    return { ...i, iniciadoEn: i.iniciadoEn.toISOString(), finalizadoEn: i.finalizadoEn?.toISOString() ?? null };
  }
}

export class EvaluacionAgotadaDto {
  evaluacionId: string;
  titulo: string;
  //null = la evaluacion final
  tema: string | null;
  cursoId: string;
  curso: string;
  usados: number;
  ultimaCalificacion: number | null;
}
