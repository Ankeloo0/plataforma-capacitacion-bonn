import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import type { PersonaSab } from '../sab/sab.repository.js';
import { ASIGNADOS, type Cobertura, DESTINO_COINCIDE, destinoLlegaDesde, PERSONAS, personasComoJson, valoresDeCobertura } from './personas.sql.js';

export interface AsignacionNueva {
  empleadoId: string;
  cursoId: string;
}

export interface EmpleadoConOtroPlazo {
  empleadoId: string;
  destinoIds: string[];
}

export interface PersonaAsignada {
  sabUsuarioId: number;
  asignadoEn: Date | null;
  fechaLimite: string | null;
  destinoIds: string[];
}

//un curso como lo recibe un empleado; fechaLimite es la de su asignacion, que ya toma la fija del curso
export interface CursoDelEmpleado {
  id: string;
  titulo: string;
  descripcion: string | null;
  imagenArchivoId: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  asignadoEn: Date | null;
  temas: number;
  vencido: boolean;
  completado: boolean;
}

export interface FiltroCursosDelEmpleado {
  cursoId?: string;
  search?: string;
  obligatorio?: boolean;
  //con fecha limite que todavia no pasa
  porVencer?: boolean;
  //con algun material visible completado, sin vencer y sin certificado
  enProceso?: boolean;
  //con certificado
  completados?: boolean;
  //sin certificado
  pendientes?: boolean;
  offset: number;
  limit: number;
}

@Injectable()
export class AsignacionesRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //solo revisa a las personas que recibe: quien no viene en la respuesta de SAB conserva sus cursos.
  //primero quita los que ya no le tocan y despues agrega los que le faltan. Una fila que ya existe no cambia:
  //a nadie se le recorta el plazo
  async sincronizar(personas: PersonaSab[], cursoId: string | null, zonaHoraria: string, m: EntityManager): Promise<AsignacionNueva[]> {
    const json = personasComoJson(personas);
    await m.query(
      `INSERT INTO usuarios (sab_usuario_id) SELECT unnest($1::int[]) ON CONFLICT (sab_usuario_id) DO NOTHING`,
      [personas.map((p) => p.idUsuario)],
    );

    //para borrar no se mira si el curso esta publicado: archivar y reactivar conserva la fecha
    await m.query(
      `WITH ${PERSONAS}
       DELETE FROM cursos_asignaciones a
       USING personas p
       WHERE p.usuario_id = a.empleado_id AND ($2::uuid IS NULL OR a.curso_id = $2)
         AND NOT EXISTS (SELECT 1 FROM cursos_destinos d WHERE d.curso_id = a.curso_id AND ${DESTINO_COINCIDE})`,
      [json, cursoId],
    );

    //con varios destinos con dias vale el plazo mas corto; con fecha fija del curso no se guarda plazo
    return m.query(
      `WITH ${PERSONAS}
       INSERT INTO cursos_asignaciones (empleado_id, curso_id, asignado_en, fecha_limite)
       SELECT p.usuario_id, c.id, now(),
              CASE WHEN c.fecha_limite IS NULL
                   THEN (now() AT TIME ZONE $3)::date + min(d.dias_para_completar)::int
              END
       FROM personas p
       JOIN cursos_destinos d ON ${DESTINO_COINCIDE}
       JOIN cursos c ON c.id = d.curso_id AND c.estado = 'PUBLICADO'
       WHERE ($2::uuid IS NULL OR c.id = $2)
       GROUP BY p.usuario_id, c.id
       ON CONFLICT (empleado_id, curso_id) DO NOTHING
       RETURNING empleado_id AS "empleadoId", curso_id AS "cursoId"`,
      [json, cursoId, zonaHoraria],
    );
  }

  //quienes ya tienen el curso y coinciden con el destino, pero su fecha limite no es la que darian sus dias;
  //con los otros destinos por los que lo reciben
  async conOtroPlazo(personas: PersonaSab[], destinoId: string, zonaHoraria: string, manager: EntityManager): Promise<EmpleadoConOtroPlazo[]> {
    return manager.query(
      `WITH ${PERSONAS}
       SELECT p.usuario_id AS "empleadoId",
              ARRAY(SELECT d.id FROM cursos_destinos d
                    WHERE d.curso_id = a.curso_id AND d.id <> $2 AND ${DESTINO_COINCIDE}
                    ORDER BY d.creado_en) AS "destinoIds"
       FROM cursos_destinos d
       JOIN cursos_asignaciones a ON a.curso_id = d.curso_id
       JOIN personas p ON p.usuario_id = a.empleado_id
       WHERE d.id = $2 AND ${DESTINO_COINCIDE}
         AND a.fecha_limite IS DISTINCT FROM (a.asignado_en AT TIME ZONE $3)::date + d.dias_para_completar`,
      [personasComoJson(personas), destinoId, zonaHoraria],
    );
  }

  //quienes ya tienen el curso y coinciden con alguno de estos destinos
  async conCursoPorDestinos(personas: PersonaSab[], destinoIds: string[], manager: EntityManager): Promise<string[]> {
    const filas: { empleadoId: string }[] = await manager.query(
      `WITH ${PERSONAS}
       SELECT DISTINCT p.usuario_id AS "empleadoId"
       FROM cursos_destinos d
       JOIN cursos_asignaciones a ON a.curso_id = d.curso_id
       JOIN personas p ON p.usuario_id = a.empleado_id
       WHERE d.id = ANY($2) AND ${DESTINO_COINCIDE}`,
      [personasComoJson(personas), destinoIds],
    );
    return filas.map((f) => f.empleadoId);
  }

  //la nueva fecha limite se cuenta desde hoy en la zona de la plataforma
  async cambiarPlazo(cursoId: string, empleadoIds: string[], dias: number, zonaHoraria: string, manager: EntityManager): Promise<void> {
    await manager.query(
      `UPDATE cursos_asignaciones SET fecha_limite = (now() AT TIME ZONE $1)::date + $2::int
       WHERE curso_id = $3 AND empleado_id = ANY($4)`,
      [zonaHoraria, dias, cursoId, empleadoIds],
    );
  }

  async contar(cursoId: string, manager: EntityManager): Promise<number> {
    const [{ total }] = await manager.query(`SELECT count(*)::int AS total FROM cursos_asignaciones WHERE curso_id = $1`, [cursoId]);
    return total;
  }

  async hoyMas(dias: number, zonaHoraria: string): Promise<string> {
    const [{ fecha }] = await this.dataSource.query(`SELECT to_char((now() AT TIME ZONE $1)::date + $2::int, 'YYYY-MM-DD') AS fecha`, [
      zonaHoraria,
      dias,
    ]);
    return fecha;
  }

  //de esas personas, quienes reciben el curso y por que destinos, en el mismo orden
  async listarAsignados(
    personas: PersonaSab[],
    cursoId: string,
    filtros: { offset: number; limit: number },
  ): Promise<{ asignados: PersonaAsignada[]; total: number }> {
    const json = personasComoJson(personas);
    const [{ total }] = await this.dataSource.query(`WITH ${ASIGNADOS} SELECT count(*)::int AS total FROM asignados WHERE curso_id = $2`, [
      json,
      cursoId,
    ]);
    const asignados: PersonaAsignada[] = await this.dataSource.query(
      `WITH ${ASIGNADOS}
       SELECT v.sab_usuario_id AS "sabUsuarioId", v.asignado_en AS "asignadoEn", to_char(v.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
              ARRAY(SELECT d.id FROM cursos_destinos d
                    WHERE d.curso_id = v.curso_id AND ${DESTINO_COINCIDE}
                    ORDER BY d.creado_en) AS "destinoIds"
       FROM asignados v JOIN personas p ON p.sab_usuario_id = v.sab_usuario_id
       WHERE v.curso_id = $2
       ORDER BY v.orden
       OFFSET $3 LIMIT $4`,
      [json, cursoId, filtros.offset, filtros.limit],
    );
    return { asignados, total };
  }

  //los cursos publicados que recibe una persona, obligatorios y proximos a vencer primero
  async cursosDeEmpleado(
    persona: PersonaSab,
    filtros: FiltroCursosDelEmpleado,
    zonaHoraria: string,
    diasAntesDeVencer: number,
  ): Promise<{ cursos: CursoDelEmpleado[]; total: number }> {
    const params: unknown[] = [personasComoJson([persona]), zonaHoraria];
    let donde = 'true';
    if (filtros.cursoId) {
      params.push(filtros.cursoId);
      donde += ` AND v.curso_id = $${params.length}`;
    }
    if (filtros.search) {
      params.push(patronBusqueda(filtros.search));
      donde += ` AND c.titulo ILIKE $${params.length}`;
    }
    if (filtros.obligatorio) donde += ' AND c.es_obligatorio';
    if (filtros.porVencer) {
      params.push(diasAntesDeVencer);
      donde += ` AND v.fecha_limite BETWEEN hoy.dia AND hoy.dia + $${params.length}::int AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id)`;
    }
    if (filtros.completados) donde += ` AND EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id)`;
    if (filtros.pendientes) donde += ` AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id)`;
    if (filtros.enProceso) {
      donde += ` AND coalesce(v.fecha_limite >= hoy.dia, true) AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id)
                 AND EXISTS (SELECT 1 FROM progreso_materiales pm
                             JOIN materiales m ON m.id = pm.material_id AND m.activo
                             JOIN temas t ON t.id = m.tema_id AND t.activo
                             WHERE t.curso_id = v.curso_id AND pm.empleado_id = v.usuario_id AND pm.completado_en IS NOT NULL)`;
    }
    //hoy en la zona de la plataforma, no en la del servidor
    const desde = `FROM asignados v
       JOIN cursos c ON c.id = v.curso_id
       CROSS JOIN (SELECT (now() AT TIME ZONE $2)::date AS dia) hoy
       WHERE ${donde}`;

    const [{ total }] = await this.dataSource.query(`WITH ${ASIGNADOS} SELECT count(*)::int AS total ${desde}`, params);
    const cursos: CursoDelEmpleado[] = await this.dataSource.query(
      `WITH ${ASIGNADOS}
       SELECT c.id, c.titulo, c.descripcion, c.imagen_archivo_id AS "imagenArchivoId",
              c.duracion_horas::float AS "duracionHoras", c.es_obligatorio AS "esObligatorio",
              to_char(v.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite", v.asignado_en AS "asignadoEn",
              (SELECT count(*)::int FROM temas t WHERE t.curso_id = c.id AND t.activo) AS temas,
              coalesce(v.fecha_limite < hoy.dia, false) AS vencido,
              EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id) AS completado
       ${desde}
       ORDER BY EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.usuario_id AND ce.curso_id = v.curso_id), c.es_obligatorio DESC, v.fecha_limite ASC NULLS LAST, v.asignado_en DESC NULLS LAST, c.titulo, c.id
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, filtros.offset, filtros.limit],
    );
    return { cursos, total };
  }

  //de esos cursos, los que la persona recibe hoy por algun destino; solo cursos publicados
  async cursosQueRecibe(persona: PersonaSab, cursoIds: string[]): Promise<string[]> {
    if (cursoIds.length === 0) return [];
    const filas: { cursoId: string }[] = await this.dataSource.query(
      `WITH ${ASIGNADOS} SELECT curso_id AS "cursoId" FROM asignados WHERE curso_id = ANY($2)`,
      [personasComoJson([persona]), cursoIds],
    );
    return filas.map((f) => f.cursoId);
  }

  //si algun destino del curso llega a esas sucursales, en cualquier estado del curso
  async llegaA(cursoId: string, cobertura: Cobertura): Promise<boolean> {
    const [fila] = await this.dataSource.query(
      `SELECT 1 FROM cursos_destinos d WHERE d.curso_id = $1 AND ${destinoLlegaDesde(2)} LIMIT 1`,
      [cursoId, ...valoresDeCobertura(cobertura)],
    );
    return Boolean(fila);
  }
}
