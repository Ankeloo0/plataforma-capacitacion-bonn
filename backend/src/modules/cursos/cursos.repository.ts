import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity.js';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import { DESTINO_LLEGA_A_SUCURSAL } from '../asignaciones/destino-coincide.js';
import type { DestinosDelCurso } from './cursos-acceso.service.js';
import type { QueryCursosDto } from './dto/curso.dto.js';
import { Curso, ESTADOS_CURSO, type EstadoCurso } from './entities/curso.entity.js';

// Lo que puede ver un administrador: lo que creo y lo que llega a sus sucursales
export interface VisibleParaAdmin {
  actorId: string;
  sucursalIds: string[];
}

//algun destino del curso c llega a una sucursal s que cumple la condicion
const llegaA = (condicion: string) =>
  `EXISTS (SELECT 1 FROM cursos_destinos d JOIN sucursales s ON ${DESTINO_LLEGA_A_SUCURSAL}
           WHERE d.curso_id = c.id AND ${condicion})`;

export interface EvaluacionIncompleta {
  titulo: string;
  activas: number;
  porIntento: number | null;
}

export interface CursoDetalle {
  curso: Curso;
  creadoPorNombre: string | null;
  actualizadoPorNombre: string | null;
}

@Injectable()
export class CursosRepository {
  constructor(@InjectRepository(Curso) private readonly repo: Repository<Curso>) {}

  // visible: null = todos los cursos (superusuario)
  async listar(filtros: QueryCursosDto, visible: VisibleParaAdmin | null): Promise<{ cursos: CursoDetalle[]; total: number }> {
    const consulta = this.repo.createQueryBuilder('c');
    if (visible) {
      consulta.andWhere(`(c.creado_por = :actorId OR ${llegaA('s.id = ANY(:sucursalIds)')})`, {
        actorId: visible.actorId,
        sucursalIds: visible.sucursalIds,
      });
    }
    if (filtros.search) consulta.andWhere('c.titulo ILIKE :patron', { patron: patronBusqueda(filtros.search) });
    if (filtros.estado) consulta.andWhere('c.estado = :estado', { estado: filtros.estado });
    if (filtros.marcaId) consulta.andWhere(llegaA('s.marca_id = :marcaId'), { marcaId: filtros.marcaId });
    if (filtros.sucursalId) consulta.andWhere(llegaA('s.id = :sucursalId'), { sucursalId: filtros.sucursalId });

    const total = await consulta.getCount();
    const resultado = await this.conAuditoria(consulta)
      .orderBy('c.actualizado_en', 'DESC')
      .offset(filtros.offset)
      .limit(filtros.limit)
      .getRawAndEntities();
    return { cursos: combinar(resultado), total };
  }

  async buscarDetalle(id: string): Promise<CursoDetalle | null> {
    const resultado = await this.conAuditoria(this.repo.createQueryBuilder('c').where('c.id = :id', { id })).getRawAndEntities();
    return combinar(resultado)[0] ?? null;
  }

  // Los destinos de cada curso vistos desde esas sucursales: cuantos hay, cuantos son de ellas
  // (SUCURSAL o EMPLEADO) y si alguno llega a ellas
  async destinosDe(cursoIds: string[], sucursalIds: string[]): Promise<Map<string, DestinosDelCurso>> {
    if (cursoIds.length === 0) return new Map();
    const filas: { id: string; total: number; en_alcance: number; llega: boolean }[] = await this.repo.query(
      `SELECT c.id,
              count(cd.id)::int AS total,
              count(cd.id) FILTER (
                WHERE (cd.tipo = 'SUCURSAL' AND cd.sucursal_id = ANY($2))
                   OR (cd.tipo = 'EMPLEADO' AND cu.sucursal_id = ANY($2)))::int AS en_alcance,
              ${llegaA('s.id = ANY($2)')} AS llega
       FROM unnest($1::uuid[]) AS c(id)
       LEFT JOIN cursos_destinos cd ON cd.curso_id = c.id
       LEFT JOIN empleados ce ON ce.id = cd.empleado_id
       LEFT JOIN usuarios cu ON cu.id = ce.usuario_id
       GROUP BY c.id`,
      [cursoIds, sucursalIds],
    );
    return new Map(filas.map((f) => [f.id, { total: f.total, enAlcance: f.en_alcance, llegaAAlcance: f.llega }]));
  }

  buscarPorId(id: string): Promise<Curso | null> {
    return this.repo.findOneBy({ id });
  }

  crear(datos: Partial<Curso>): Promise<Curso> {
    return this.repo.save(this.repo.create(datos));
  }

  // Bloqueo optimista: solo actualiza si nadie guardo despues de que se leyo.
  // date_trunc porque PostgreSQL guarda microsegundos y JavaScript solo milisegundos.
  // Devuelve false si la fila cambio; actualizado_en lo pone TypeORM.
  async actualizarSiNoCambio(id: string, leidoEn: Date, cambios: QueryDeepPartialEntity<Curso>): Promise<boolean> {
    const resultado = await this.repo
      .createQueryBuilder()
      .update(Curso)
      .set(cambios)
      .where('id = :id', { id })
      .andWhere(`date_trunc('milliseconds', actualizado_en) = :leidoEn`, { leidoEn })
      .execute();
    return resultado.affected === 1;
  }

  guardar(curso: Curso): Promise<Curso> {
    return this.repo.save(curso);
  }

  //solo cambia si sigue en el estado esperado; false si alguien lo cambio antes
  async cambiarEstado(id: string, desde: EstadoCurso, hacia: EstadoCurso, actorId: string, manager: EntityManager): Promise<boolean> {
    const resultado = await manager
      .createQueryBuilder()
      .update(Curso)
      .set({
        estado: hacia,
        actualizadoPor: actorId,
        ...(desde === ESTADOS_CURSO.BORRADOR && { publicadoEn: () => 'now()' }),
      })
      .where('id = :id AND estado = :desde', { id, desde })
      .execute();
    return resultado.affected === 1;
  }

  async contarTemasVisibles(id: string): Promise<number> {
    const [fila] = await this.repo.query(`SELECT count(*)::int AS total FROM temas WHERE curso_id = $1 AND activo`, [id]);
    return fila.total;
  }

  async temasVisiblesSinMateriales(id: string): Promise<string[]> {
    const filas: { titulo: string }[] = await this.repo.query(
      `SELECT t.titulo FROM temas t
       WHERE t.curso_id = $1 AND t.activo
         AND NOT EXISTS (SELECT 1 FROM materiales m WHERE m.tema_id = t.id AND m.activo)
       ORDER BY t.orden`,
      [id],
    );
    return filas.map((f) => f.titulo);
  }

  async tieneEvaluacionFinal(id: string): Promise<boolean> {
    const [fila] = await this.repo.query(`SELECT 1 FROM evaluaciones WHERE curso_id = $1`, [id]);
    return Boolean(fila);
  }

  // La final y las de temas visibles sin preguntas activas, o con menos de las que piden por intento
  async evaluacionesIncompletas(id: string): Promise<EvaluacionIncompleta[]> {
    return this.repo.query(
      `SELECT e.titulo, count(p.id)::int AS activas, e.preguntas_por_intento AS "porIntento"
       FROM evaluaciones e
       LEFT JOIN temas t ON t.id = e.tema_id
       LEFT JOIN preguntas p ON p.evaluacion_id = e.id AND p.activo
       WHERE e.curso_id = $1 OR (t.curso_id = $1 AND t.activo)
       GROUP BY e.id, t.orden
       HAVING count(p.id) < greatest(1, coalesce(e.preguntas_por_intento, 1))
       ORDER BY t.orden NULLS LAST`,
      [id],
    );
  }

  async archivosDeMateriales(id: string): Promise<string[]> {
    const filas: { archivo_id: string }[] = await this.repo.query(
      `SELECT m.archivo_id FROM materiales m JOIN temas t ON t.id = m.tema_id
       WHERE t.curso_id = $1 AND m.archivo_id IS NOT NULL
       UNION ALL
       SELECT i.archivo_id FROM materiales_imagenes i
       JOIN materiales m ON m.id = i.material_id JOIN temas t ON t.id = m.tema_id
       WHERE t.curso_id = $1`,
      [id],
    );
    return filas.map((f) => f.archivo_id);
  }

  //temas y materiales se borran en cascada; false si ya no es borrador
  async eliminarBorrador(id: string): Promise<boolean> {
    const resultado = await this.repo.delete({ id, estado: ESTADOS_CURSO.BORRADOR });
    return resultado.affected === 1;
  }

  // suma de los materiales activos de los temas activos, en horas. Se llama en la misma transaccion
  // que cambia el contenido, y marca el curso como modificado por quien hizo el cambio.
  async recalcularDuracion(cursoId: string, actorId: string, manager: EntityManager): Promise<void> {
    await manager.query(
      `UPDATE cursos SET
         duracion_horas = coalesce((
           SELECT sum(m.duracion_segundos) FROM materiales m
           JOIN temas t ON t.id = m.tema_id
           WHERE t.curso_id = $1 AND t.activo AND m.activo
         ), 0) / 3600.0,
         actualizado_por = $2,
         actualizado_en = now()
       WHERE id = $1`,
      [cursoId, actorId],
    );
  }

  async marcarModificado(cursoId: string, actorId: string, manager: EntityManager): Promise<void> {
    await manager.query(`UPDATE cursos SET actualizado_por = $2, actualizado_en = now() WHERE id = $1`, [cursoId, actorId]);
  }

  private conAuditoria(consulta: SelectQueryBuilder<Curso>): SelectQueryBuilder<Curso> {
    return consulta
      .leftJoin('usuarios', 'creador', 'creador.id = c.creado_por')
      .leftJoin('usuarios', 'editor', 'editor.id = c.actualizado_por')
      .addSelect(
        `concat_ws(' ', creador.nombres, creador.apellido_paterno, creador.apellido_materno)`,
        'creado_por_nombre',
      )
      .addSelect(
        `concat_ws(' ', editor.nombres, editor.apellido_paterno, editor.apellido_materno)`,
        'actualizado_por_nombre',
      );
  }
}

function combinar({ entities, raw }: { entities: Curso[]; raw: Record<string, unknown>[] }): CursoDetalle[] {
  return entities.map((curso) => {
    const fila = raw.find((r) => r.c_id === curso.id)!;
    return {
      curso,
      creadoPorNombre: (fila.creado_por_nombre as string) || null,
      actualizadoPorNombre: (fila.actualizado_por_nombre as string) || null,
    };
  });
}
