import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, type EntityManager } from 'typeorm';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { CursosService } from '../cursos/cursos.service.js';
import { type Curso, ESTADOS_CURSO } from '../cursos/entities/curso.entity.js';
import { TemasService } from '../cursos/temas.service.js';
import type { ActualizarEvaluacionDto, CrearEvaluacionDto } from './dto/evaluacion.dto.js';
import { EvaluacionResponseDto, EvaluacionResumenDto } from './dto/evaluacion-response.dto.js';
import type { Evaluacion } from './entities/evaluacion.entity.js';
import { EvaluacionesRepository } from './evaluaciones.repository.js';
import { PreguntasRepository } from './preguntas.repository.js';

export const EVALUACION_MODIFICADA = {
  message: 'Esta evaluación cambió mientras la editabas. Recarga para ver los cambios.',
  code: 'CURSO_MODIFICADO',
};

const EVALUACION_NO_ENCONTRADA = { message: 'La evaluación no existe.', code: 'EVALUACION_NO_ENCONTRADA' };

export interface EvaluacionEditable {
  evaluacion: Evaluacion;
  curso: Curso;
}

//evaluaciones de tema y final de un curso; se ven y se editan con el curso.
//cada cambio marca el curso como modificado en la misma transaccion
@Injectable()
export class EvaluacionesService {
  constructor(
    private readonly evaluacionesRepository: EvaluacionesRepository,
    private readonly preguntasRepository: PreguntasRepository,
    private readonly cursosService: CursosService,
    private readonly temasService: TemasService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async listar(cursoId: string, actor: UsuarioSesion): Promise<EvaluacionResumenDto[]> {
    await this.cursosService.buscarVisible(cursoId, actor);
    const evaluaciones = await this.evaluacionesRepository.listarPorCurso(cursoId);
    const activas = await this.evaluacionesRepository.contarPreguntasActivas(evaluaciones.map((e) => e.id));
    return evaluaciones.map((e) => EvaluacionResumenDto.desde(e, cursoId, activas.get(e.id) ?? 0));
  }

  async obtener(id: string, actor: UsuarioSesion): Promise<EvaluacionResponseDto> {
    const encontrada = await this.evaluacionesRepository.buscarConCurso(id);
    if (!encontrada) throw new NotFoundException(EVALUACION_NO_ENCONTRADA);
    await this.cursosService.buscarVisible(encontrada.cursoId, actor);
    return this.respuesta(encontrada.evaluacion, encontrada.cursoId);
  }

  //una sola por curso: la segunda la rechaza uq_evaluaciones_final con 409
  async crearFinal(cursoId: string, datos: CrearEvaluacionDto, actor: UsuarioSesion): Promise<EvaluacionResponseDto> {
    await this.cursosService.buscarEditable(cursoId, actor);
    const evaluacion = await this.dataSource.transaction(async (manager) => {
      const nueva = await this.evaluacionesRepository.crear({ ...valores(datos), cursoId, creadoPor: actor.id }, manager);
      await this.cursosService.marcarModificado(cursoId, actor.id, manager);
      return nueva;
    });
    return this.respuesta(evaluacion, cursoId);
  }

  //una sola por tema: la segunda la rechaza uq_evaluaciones_tema con 409
  async crearDeTema(temaId: string, datos: CrearEvaluacionDto, actor: UsuarioSesion): Promise<EvaluacionResponseDto> {
    const tema = await this.temasService.buscarEditable(temaId, actor);
    const evaluacion = await this.dataSource.transaction(async (manager) => {
      const nueva = await this.evaluacionesRepository.crear({ ...valores(datos), temaId, creadoPor: actor.id }, manager);
      await this.cursosService.marcarModificado(tema.cursoId, actor.id, manager);
      return nueva;
    });
    return this.respuesta(evaluacion, tema.cursoId);
  }

  //si alguien guardo la evaluacion despues de que se leyo, no se sobrescribe nada
  async actualizar(id: string, datos: ActualizarEvaluacionDto, actor: UsuarioSesion): Promise<EvaluacionResponseDto> {
    const { evaluacion, curso } = await this.buscarEditable(id, actor);
    await this.guardarCambio(curso, id, actor, async (manager) => {
      const actualizada = await this.evaluacionesRepository.actualizarSiNoCambio(
        id,
        new Date(datos.actualizadoEn),
        {
          ...(datos.titulo !== undefined && { titulo: datos.titulo }),
          ...(datos.instrucciones !== undefined && { instrucciones: datos.instrucciones }),
          ...(datos.tiempoLimiteMinutos !== undefined && { tiempoLimiteMinutos: datos.tiempoLimiteMinutos }),
          ...(datos.maxIntentos !== undefined && { maxIntentos: datos.maxIntentos }),
          ...(datos.preguntasPorIntento !== undefined && { preguntasPorIntento: datos.preguntasPorIntento }),
          actualizadoPor: actor.id,
        },
        manager,
      );
      if (!actualizada) throw new ConflictException(EVALUACION_MODIFICADA);
    });
    return this.obtenerEditable(evaluacion.id, curso.id);
  }

  //la final se puede quitar mientras el curso es borrador; despues el curso la necesita
  async eliminar(id: string, actor: UsuarioSesion): Promise<void> {
    const { evaluacion, curso } = await this.buscarEditable(id, actor);
    if (evaluacion.cursoId && curso.estado !== ESTADOS_CURSO.BORRADOR) {
      throw new ConflictException({
        message: 'El curso ya se publicó: su evaluación final no se elimina. Puedes editar sus preguntas.',
        code: 'EVALUACION_FINAL_OBLIGATORIA',
      });
    }
    if (await this.evaluacionesRepository.tieneIntentos(id)) {
      throw new ConflictException({
        message: 'Algún empleado ya presentó esta evaluación: no se puede eliminar. Puedes ocultar su tema.',
        code: 'CONTENIDO_CON_AVANCE',
      });
    }
    await this.dataSource.transaction(async (manager) => {
      await this.evaluacionesRepository.eliminar(id, manager);
      await this.cursosService.marcarModificado(curso.id, actor.id, manager);
    });
  }

  async buscarEditable(id: string, actor: UsuarioSesion): Promise<EvaluacionEditable> {
    const encontrada = await this.evaluacionesRepository.buscarConCurso(id);
    if (!encontrada) throw new NotFoundException(EVALUACION_NO_ENCONTRADA);
    const curso = await this.cursosService.buscarEditable(encontrada.cursoId, actor);
    return { evaluacion: encontrada.evaluacion, curso };
  }

  //aplica un cambio a la evaluacion o a sus preguntas y marca el curso como modificado.
  //en un curso publicado o archivado, una evaluacion que ya se puede presentar debe seguir pudiendose presentar
  async guardarCambio<T>(curso: Curso, evaluacionId: string, actor: UsuarioSesion, cambio: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(async (manager) => {
      await this.evaluacionesRepository.bloquear(evaluacionId, manager);
      const enUso = curso.estado !== ESTADOS_CURSO.BORRADOR && (await this.evaluacionesRepository.sePuedePresentar(evaluacionId, manager));
      const resultado = await cambio(manager);
      if (enUso && !(await this.evaluacionesRepository.sePuedePresentar(evaluacionId, manager))) {
        throw new UnprocessableEntityException({
          message:
            'El curso ya se publicó: la evaluación debe conservar al menos una pregunta activa, y no menos de las que pide por intento.',
          code: 'EVALUACION_EN_USO',
        });
      }
      await this.cursosService.marcarModificado(curso.id, actor.id, manager);
      return resultado;
    });
  }

  private async obtenerEditable(id: string, cursoId: string): Promise<EvaluacionResponseDto> {
    const encontrada = await this.evaluacionesRepository.buscarConCurso(id);
    return this.respuesta(encontrada!.evaluacion, cursoId);
  }

  private async respuesta(evaluacion: Evaluacion, cursoId: string): Promise<EvaluacionResponseDto> {
    const preguntas = await this.preguntasRepository.listarPorEvaluacion(evaluacion.id);
    const usadas = await this.preguntasRepository.usadas(preguntas.map((p) => p.id));
    return EvaluacionResponseDto.conPreguntas(evaluacion, cursoId, preguntas, usadas);
  }
}

//los opcionales que no llegan quedan sin limite
function valores(datos: CrearEvaluacionDto): Partial<Evaluacion> {
  return {
    titulo: datos.titulo,
    instrucciones: datos.instrucciones ?? null,
    tiempoLimiteMinutos: datos.tiempoLimiteMinutos ?? null,
    maxIntentos: datos.maxIntentos ?? null,
    preguntasPorIntento: datos.preguntasPorIntento ?? null,
  };
}
