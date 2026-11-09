import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { ActualizarPreguntaDto, CrearPreguntaDto } from './dto/evaluacion.dto.js';
import { PreguntaResponseDto } from './dto/evaluacion-response.dto.js';
import { type Pregunta, TIPOS_PREGUNTA } from './entities/pregunta.entity.js';
import { EVALUACION_MODIFICADA, type EvaluacionEditable, EvaluacionesService } from './evaluaciones.service.js';
import { PreguntasRepository } from './preguntas.repository.js';

// Preguntas de una evaluacion. Se validan al guardarlas,
// asi una evaluacion nunca tiene preguntas invalidas.
// Una que ya salio en un intento no se edita ni se borra: se desactiva y se crea otra.
@Injectable()
export class PreguntasService {
  constructor(
    private readonly preguntasRepository: PreguntasRepository,
    private readonly evaluacionesService: EvaluacionesService,
  ) {}

  async crear(evaluacionId: string, datos: CrearPreguntaDto, actor: UsuarioSesion): Promise<PreguntaResponseDto> {
    exigirValida(datos);
    const { curso } = await this.evaluacionesService.buscarEditable(evaluacionId, actor);
    const nueva = await this.evaluacionesService.guardarCambio(curso, evaluacionId, actor, (manager) =>
      this.preguntasRepository.crear(
        { evaluacionId, tipo: datos.tipo, enunciado: datos.enunciado, creadoPor: actor.id },
        datos.opciones,
        manager,
      ),
    );
    return this.obtener(nueva.id);
  }

  // si alguien guardo la pregunta despues de que se leyo, no se sobrescribe nada
  async actualizar(id: string, datos: ActualizarPreguntaDto, actor: UsuarioSesion): Promise<PreguntaResponseDto> {
    exigirValida(datos);
    const { pregunta, curso } = await this.buscarEditable(id, actor);
    await this.evaluacionesService.guardarCambio(curso, pregunta.evaluacionId, actor, async (manager) => {
      await this.exigirSinUso(id, manager);
      const actualizada = await this.preguntasRepository.actualizarSiNoCambio(
        id,
        new Date(datos.actualizadoEn),
        { tipo: datos.tipo, enunciado: datos.enunciado, actualizadoPor: actor.id },
        manager,
      );
      if (!actualizada) throw new ConflictException(EVALUACION_MODIFICADA);
      await this.preguntasRepository.reemplazarOpciones(id, datos.opciones, manager);
    });
    return this.obtener(id);
  }

  // Desactivada deja de salir en los intentos nuevos
  async cambiarActivo(id: string, activo: boolean, actor: UsuarioSesion): Promise<PreguntaResponseDto> {
    const { pregunta, curso } = await this.buscarEditable(id, actor);
    await this.evaluacionesService.guardarCambio(curso, pregunta.evaluacionId, actor, (manager) =>
      this.preguntasRepository.cambiarActivo(id, activo, actor.id, manager),
    );
    return this.obtener(id);
  }

  async eliminar(id: string, actor: UsuarioSesion): Promise<void> {
    const { pregunta, curso } = await this.buscarEditable(id, actor);
    await this.evaluacionesService.guardarCambio(curso, pregunta.evaluacionId, actor, async (manager) => {
      await this.exigirSinUso(id, manager);
      await this.preguntasRepository.eliminar(id, manager);
    });
  }

  private async buscarEditable(id: string, actor: UsuarioSesion): Promise<EvaluacionEditable & { pregunta: Pregunta }> {
    const pregunta = await this.preguntasRepository.buscarPorId(id);
    if (!pregunta) throw new NotFoundException({ message: 'La pregunta no existe.', code: 'PREGUNTA_NO_ENCONTRADA' });
    return { ...(await this.evaluacionesService.buscarEditable(pregunta.evaluacionId, actor)), pregunta };
  }

  //dentro de guardarCambio: iniciar un intento espera a que termine y al reves
  private async exigirSinUso(id: string, manager: EntityManager): Promise<void> {
    if (await this.preguntasRepository.estaEnUso(id, manager)) {
      throw new ConflictException({
        message: 'Esta pregunta ya salió en una evaluación presentada: desactívala y crea una nueva.',
        code: 'PREGUNTA_EN_USO',
      });
    }
  }

  private async obtener(id: string): Promise<PreguntaResponseDto> {
    const usadas = await this.preguntasRepository.usadas([id]);
    return PreguntaResponseDto.desde((await this.preguntasRepository.buscarPorId(id))!, usadas.has(id));
  }
}

// de respuesta unica, exactamente 1 correcta; de respuesta multiple, al menos 1.
// Cuantas opciones lleva lo revisa el DTO.
export function exigirValida(datos: CrearPreguntaDto): void {
  const invalida = (message: string) => new BadRequestException({ message, code: 'PREGUNTA_INVALIDA' });
  const correctas = datos.opciones.filter((o) => o.esCorrecta).length;
  if (datos.tipo === TIPOS_PREGUNTA.UNICA && correctas !== 1) {
    throw invalida('Una pregunta de respuesta única lleva exactamente una opción correcta.');
  }
  if (datos.tipo === TIPOS_PREGUNTA.MULTIPLE && correctas === 0) {
    throw invalida('Marca al menos una opción correcta.');
  }
  const textos = datos.opciones.map((o) => o.texto.toLocaleLowerCase('es'));
  if (new Set(textos).size !== textos.length) throw invalida('Dos opciones tienen el mismo texto.');
}
