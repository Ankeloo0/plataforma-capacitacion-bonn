import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';

const TIPOS_NOTIFICACION = ['CURSO_ASIGNADO', 'CURSO_POR_VENCER', 'CERTIFICADO_EMITIDO'] as const;
export type TipoNotificacion = (typeof TIPOS_NOTIFICACION)[number];

export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje: string;
  cursoId: string | null;
  leidaEn: Date | null;
  creadoEn: Date;
}

//"12 de diciembre", sin depender del idioma del servidor
const FECHA_LARGA = (columna: string) =>
  `extract(day FROM ${columna})::int || ' de ' ||
   (ARRAY['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'])[extract(month FROM ${columna})::int]`;

@Injectable()
export class NotificacionesRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async cursosAsignados(empleadoIds: string[], cursoIds: string[], manager: EntityManager): Promise<void> {
    await manager.query(
      `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, curso_id)
       SELECT n.empleado_id, 'CURSO_ASIGNADO', 'Nuevo curso asignado',
              '«' || c.titulo || '» ya está en Mis cursos.' ||
              CASE WHEN coalesce(c.fecha_limite, a.fecha_limite) IS NOT NULL
                   THEN ' Tienes hasta el ' || ${FECHA_LARGA('coalesce(c.fecha_limite, a.fecha_limite)')} || ' para completarlo.'
                   ELSE ''
              END,
              c.id
       FROM unnest($1::uuid[], $2::uuid[]) AS n(empleado_id, curso_id)
       JOIN cursos c ON c.id = n.curso_id
       LEFT JOIN cursos_asignaciones a ON a.empleado_id = n.empleado_id AND a.curso_id = n.curso_id`,
      [empleadoIds, cursoIds],
    );
  }

  async certificadoEmitido(empleadoId: string, cursoId: string, folio: string, manager: EntityManager): Promise<void> {
    await manager.query(
      `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, curso_id)
       SELECT $1, 'CERTIFICADO_EMITIDO', 'Certificado emitido',
              'Aprobaste «' || c.titulo || '». Tu certificado con folio ' || $3 || ' ya está en Mis certificados.', c.id
       FROM cursos c WHERE c.id = $2`,
      [empleadoId, cursoId, folio],
    );
  }

  //cursos sin certificado cuya fecha limite cae entre hoy y dentro de `dias`.
  //usa las asignaciones guardadas, que se ponen al dia a las 3:30. El indice unico deja uno solo por curso y empleado, aunque la tarea corra muchas veces.
  //a quien se dio de baja no se le quitan sus asignaciones: solo se avisa a las personas vigentes en SAB
  async porVencer(sabUsuarioIds: number[], dias: number, zonaHoraria: string): Promise<number> {
    const filas: unknown[] = await this.dataSource.query(
      `INSERT INTO notificaciones (usuario_id, tipo, titulo, mensaje, curso_id)
       SELECT a.empleado_id, 'CURSO_POR_VENCER', 'Curso por vencer',
              '«' || c.titulo || '» ' ||
              CASE WHEN v.fecha_limite = hoy.dia THEN 'vence hoy.' ELSE 'vence el ' || ${FECHA_LARGA('v.fecha_limite')} || '.' END ||
              ' Complétalo para obtener tu certificado.',
              c.id
       FROM cursos_asignaciones a
       JOIN usuarios u ON u.id = a.empleado_id AND u.sab_usuario_id = ANY($3::int[])
       JOIN cursos c ON c.id = a.curso_id AND c.estado = 'PUBLICADO'
       CROSS JOIN LATERAL (SELECT coalesce(c.fecha_limite, a.fecha_limite) AS fecha_limite) v
       CROSS JOIN (SELECT (now() AT TIME ZONE $1)::date AS dia) hoy
       WHERE v.fecha_limite BETWEEN hoy.dia AND hoy.dia + $2::int
         AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = a.empleado_id AND ce.curso_id = a.curso_id)
       ON CONFLICT (usuario_id, curso_id) WHERE tipo = 'CURSO_POR_VENCER' DO NOTHING
       RETURNING id`,
      [zonaHoraria, dias, sabUsuarioIds],
    );
    return filas.length;
  }

  //los no leidos primero
  async listar(usuarioId: string, filtros: { offset: number; limit: number }): Promise<{ notificaciones: Notificacion[]; total: number }> {
    const [{ total }]: { total: number }[] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM notificaciones WHERE usuario_id = $1`,
      [usuarioId],
    );
    const notificaciones: Notificacion[] = await this.dataSource.query(
      `SELECT id, tipo, titulo, mensaje, curso_id AS "cursoId", leida_en AS "leidaEn", creado_en AS "creadoEn"
       FROM notificaciones WHERE usuario_id = $1
       ORDER BY leida_en IS NOT NULL, creado_en DESC, id
       OFFSET $2 LIMIT $3`,
      [usuarioId, filtros.offset, filtros.limit],
    );
    return { notificaciones, total };
  }

  async noLeidas(usuarioId: string): Promise<number> {
    const [{ total }]: { total: number }[] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM notificaciones WHERE usuario_id = $1 AND leida_en IS NULL`,
      [usuarioId],
    );
    return total;
  }

  //solo los del usuario: false si el aviso no existe o es de otro
  async leer(id: string, usuarioId: string): Promise<boolean> {
    const [, afectadas]: [unknown[], number] = await this.dataSource.query(
      `UPDATE notificaciones SET leida_en = coalesce(leida_en, now()) WHERE id = $1 AND usuario_id = $2`,
      [id, usuarioId],
    );
    return afectadas > 0;
  }

  async leerTodas(usuarioId: string): Promise<void> {
    await this.dataSource.query(`UPDATE notificaciones SET leida_en = now() WHERE usuario_id = $1 AND leida_en IS NULL`, [usuarioId]);
  }
}
