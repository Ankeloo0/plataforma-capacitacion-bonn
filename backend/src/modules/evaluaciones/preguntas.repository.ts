import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import type { OpcionDto } from './dto/evaluacion.dto.js';
import { Opcion } from './entities/opcion.entity.js';
import { Pregunta } from './entities/pregunta.entity.js';

@Injectable()
export class PreguntasRepository {
  constructor(@InjectRepository(Pregunta) private readonly repo: Repository<Pregunta>) {}

  // En el orden en que se crearon, con sus opciones en el orden del editor
  listarPorEvaluacion(evaluacionId: string): Promise<Pregunta[]> {
    return this.repo.find({
      where: { evaluacionId },
      relations: { opciones: true },
      order: { creadoEn: 'ASC', id: 'ASC', opciones: { orden: 'ASC' } },
    });
  }

  buscarPorId(id: string): Promise<Pregunta | null> {
    return this.repo.findOne({ where: { id }, relations: { opciones: true }, order: { opciones: { orden: 'ASC' } } });
  }

  async crear(
    datos: Pick<Pregunta, 'evaluacionId' | 'tipo' | 'enunciado' | 'creadoPor'>,
    opciones: OpcionDto[],
    manager: EntityManager,
  ): Promise<Pregunta> {
    const pregunta = await manager.save(manager.create(Pregunta, datos));
    await this.guardarOpciones(pregunta.id, opciones, manager);
    return pregunta;
  }

  // Bloqueo optimista, igual que en cursos
  async actualizarSiNoCambio(id: string, leidoEn: Date, cambios: QueryDeepPartialEntity<Pregunta>, manager: EntityManager): Promise<boolean> {
    const resultado = await manager
      .createQueryBuilder()
      .update(Pregunta)
      .set(cambios)
      .where('id = :id', { id })
      .andWhere(`date_trunc('milliseconds', actualizado_en) = :leidoEn`, { leidoEn })
      .execute();
    return resultado.affected === 1;
  }

  //las opciones nuevas sustituyen a todas las anteriores
  async reemplazarOpciones(preguntaId: string, opciones: OpcionDto[], manager: EntityManager): Promise<void> {
    await manager.delete(Opcion, { preguntaId });
    await this.guardarOpciones(preguntaId, opciones, manager);
  }

  async cambiarActivo(id: string, activo: boolean, actorId: string, manager: EntityManager): Promise<void> {
    await manager.update(Pregunta, { id }, { activo, actualizadoPor: actorId });
  }

  // Sus opciones se borran en cascada
  async eliminar(id: string, manager: EntityManager): Promise<void> {
    await manager.delete(Pregunta, { id });
  }

  private async guardarOpciones(preguntaId: string, opciones: OpcionDto[], manager: EntityManager): Promise<void> {
    await manager.insert(
      Opcion,
      opciones.map((o, indice) => ({ preguntaId, texto: o.texto, esCorrecta: o.esCorrecta, orden: indice + 1 })),
    );
  }
}
