import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import { Evaluacion } from './entities/evaluacion.entity.js';

export interface EvaluacionConCurso {
  evaluacion: Evaluacion;
  // el de la evaluacion final, o el del tema
  cursoId: string;
}

@Injectable()
export class EvaluacionesRepository {
  constructor(@InjectRepository(Evaluacion) private readonly repo: Repository<Evaluacion>) {}

  // La final y las de sus temas, incluidas las de temas ocultos
  listarPorCurso(cursoId: string): Promise<Evaluacion[]> {
    return this.repo
      .createQueryBuilder('e')
      .leftJoin('temas', 't', 't.id = e.tema_id')
      .where('e.curso_id = :cursoId OR t.curso_id = :cursoId', { cursoId })
      .orderBy('t.orden', 'ASC', 'NULLS LAST')
      .getMany();
  }

  async buscarConCurso(id: string): Promise<EvaluacionConCurso | null> {
    const evaluacion = await this.repo.findOneBy({ id });
    if (!evaluacion) return null;
    if (evaluacion.cursoId) return { evaluacion, cursoId: evaluacion.cursoId };
    const [tema]: { curso_id: string }[] = await this.repo.query(`SELECT curso_id FROM temas WHERE id = $1`, [evaluacion.temaId]);
    return { evaluacion, cursoId: tema.curso_id };
  }

  async contarPreguntasActivas(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const filas: { id: string; activas: number }[] = await this.repo.query(
      `SELECT e.id, count(p.id)::int AS activas
       FROM unnest($1::uuid[]) AS e(id)
       LEFT JOIN preguntas p ON p.evaluacion_id = e.id AND p.activo
       GROUP BY e.id`,
      [ids],
    );
    return new Map(filas.map((f) => [f.id, f.activas]));
  }

  async tieneIntentos(id: string): Promise<boolean> {
    const [fila] = await this.repo.query(`SELECT 1 FROM intentos WHERE evaluacion_id = $1 LIMIT 1`, [id]);
    return Boolean(fila);
  }

  crear(datos: Partial<Evaluacion>, manager: EntityManager): Promise<Evaluacion> {
    return manager.save(manager.create(Evaluacion, datos));
  }

  // Bloqueo optimista, igual que en cursos
  async actualizarSiNoCambio(
    id: string,
    leidoEn: Date,
    cambios: QueryDeepPartialEntity<Evaluacion>,
    manager: EntityManager,
  ): Promise<boolean> {
    const resultado = await manager
      .createQueryBuilder()
      .update(Evaluacion)
      .set(cambios)
      .where('id = :id', { id })
      .andWhere(`date_trunc('milliseconds', actualizado_en) = :leidoEn`, { leidoEn })
      .execute();
    return resultado.affected === 1;
  }

  // Sus preguntas y opciones se borran en cascada
  async eliminar(id: string, manager: EntityManager): Promise<void> {
    await manager.delete(Evaluacion, { id });
  }

  //dos cambios a la vez sobre la misma evaluacion esperan su turno
  async bloquear(id: string, manager: EntityManager): Promise<void> {
    await manager.query(`SELECT 1 FROM evaluaciones WHERE id = $1 FOR UPDATE`, [id]);
  }

  // Tiene al menos una pregunta activa y no menos de las que pide por intento
  async sePuedePresentar(id: string, manager: EntityManager): Promise<boolean> {
    const [fila]: { completa: boolean }[] = await manager.query(
      `SELECT count(p.id) >= greatest(1, coalesce(e.preguntas_por_intento, 1)) AS completa
       FROM evaluaciones e
       LEFT JOIN preguntas p ON p.evaluacion_id = e.id AND p.activo
       WHERE e.id = $1
       GROUP BY e.id`,
      [id],
    );
    return fila?.completa ?? false;
  }
}
