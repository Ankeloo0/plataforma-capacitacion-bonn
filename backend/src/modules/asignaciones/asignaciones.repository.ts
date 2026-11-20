import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import { DESTINO_COINCIDE, DESTINO_LLEGA_A_SUCURSAL } from './destino-coincide.js';

//a quienes revisar; sin ningun campo, a todos
export interface FiltroAsignaciones {
  cursoId?: string;
  empleadoId?: string;
  usuarioId?: string;
  sucursalId?: string;
  empresaId?: string;
  puestoId?: string;
}

export interface AsignacionNueva {
  empleadoId: string;
  cursoId: string;
}

export interface EmpleadoConOtroPlazo {
  empleadoId: string;
  destinoIds: string[];
}

export interface EmpleadoAsignado {
  empleadoId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  numeroEmpleado: string;
  sucursal: string;
  empresa: string;
  puesto: string;
  area: string;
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

  //primero borra a quien ya no coincide con ningun destino y despues agrega a quien recibe el curso
  //y no tiene fila. Una fila que ya existe no cambia: a nadie se le recorta el plazo
  async sincronizar(filtro: FiltroAsignaciones, zonaHoraria: string, m: EntityManager): Promise<AsignacionNueva[]> {
    //para borrar no se mira si el curso esta publicado ni si el empleado esta activo:
    //archivar y reactivar conserva la fecha
    const borrar = condiciones(filtro, 'a.curso_id', 1);
    await m.query(
      `DELETE FROM cursos_asignaciones a
       USING empleados e
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = u.sucursal_id
       JOIN puestos p ON p.id = e.puesto_id
       WHERE e.id = a.empleado_id ${borrar.sql}
         AND NOT EXISTS (SELECT 1 FROM cursos_destinos d WHERE d.curso_id = a.curso_id AND ${DESTINO_COINCIDE})`,
      borrar.params,
    );

    //con varios destinos con dias vale el plazo mas corto; con fecha fija del curso no se guarda plazo
    const agregar = condiciones(filtro, 'v.curso_id', 2);
    const filas: AsignacionNueva[] = await m.query(
      `INSERT INTO cursos_asignaciones (empleado_id, curso_id, asignado_en, fecha_limite)
       SELECT v.empleado_id, v.curso_id, now(),
              CASE WHEN c.fecha_limite IS NULL
                   THEN (now() AT TIME ZONE $1)::date + min(d.dias_para_completar)::int
              END
       FROM v_cursos_asignados v
       JOIN cursos c ON c.id = v.curso_id
       JOIN empleados e ON e.id = v.empleado_id
       JOIN sucursales s ON s.id = v.sucursal_id
       JOIN puestos p ON p.id = e.puesto_id
       JOIN cursos_destinos d ON d.curso_id = v.curso_id AND ${DESTINO_COINCIDE}
       WHERE v.asignado_en IS NULL ${agregar.sql}
       GROUP BY v.empleado_id, v.curso_id, c.fecha_limite
       ON CONFLICT (empleado_id, curso_id) DO NOTHING
       RETURNING empleado_id AS "empleadoId", curso_id AS "cursoId"`,
      [zonaHoraria, ...agregar.params],
    );
    return filas;
  }

  //quienes ya tienen el curso y coinciden con el destino, pero su fecha limite no es la que darian sus dias;
  //con los otros destinos por los que lo reciben
  async conOtroPlazo(destinoId: string, zonaHoraria: string, manager: EntityManager): Promise<EmpleadoConOtroPlazo[]> {
    return manager.query(
      `SELECT e.id AS "empleadoId",
              ARRAY(SELECT d.id FROM cursos_destinos d
                    WHERE d.curso_id = a.curso_id AND d.id <> $1 AND ${DESTINO_COINCIDE}
                    ORDER BY d.creado_en) AS "destinoIds"
       FROM cursos_destinos d
       JOIN cursos_asignaciones a ON a.curso_id = d.curso_id
       JOIN empleados e  ON e.id = a.empleado_id
       JOIN usuarios u   ON u.id = e.usuario_id  AND u.activo
       JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
       JOIN empresas m   ON m.id = s.empresa_id  AND m.activo
       JOIN puestos p    ON p.id = e.puesto_id
       WHERE d.id = $1 AND ${DESTINO_COINCIDE}
         AND a.fecha_limite IS DISTINCT FROM (a.asignado_en AT TIME ZONE $2)::date + d.dias_para_completar`,
      [destinoId, zonaHoraria],
    );
  }

  //empleados activos que ya tienen el curso y coinciden con alguno de estos destinos
  async conCursoPorDestinos(destinoIds: string[], manager: EntityManager): Promise<string[]> {
    const filas: { empleadoId: string }[] = await manager.query(
      `SELECT DISTINCT e.id AS "empleadoId"
       FROM cursos_destinos d
       JOIN cursos_asignaciones a ON a.curso_id = d.curso_id
       JOIN empleados e  ON e.id = a.empleado_id
       JOIN usuarios u   ON u.id = e.usuario_id  AND u.activo
       JOIN sucursales s ON s.id = u.sucursal_id AND s.activo
       JOIN empresas m   ON m.id = s.empresa_id  AND m.activo
       JOIN puestos p    ON p.id = e.puesto_id
       WHERE d.id = ANY($1) AND ${DESTINO_COINCIDE}`,
      [destinoIds],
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

  async hoyMas(dias: number, zonaHoraria: string): Promise<string> {
    const [{ fecha }] = await this.dataSource.query(`SELECT to_char((now() AT TIME ZONE $1)::date + $2::int, 'YYYY-MM-DD') AS fecha`, [
      zonaHoraria,
      dias,
    ]);
    return fecha;
  }

  //quienes reciben el curso y por que destinos; el administrador solo ve los de sus sucursales
  async listarAsignados(
    cursoId: string,
    filtros: { search?: string; offset: number; limit: number },
    alcance: Alcance,
  ): Promise<{ asignados: EmpleadoAsignado[]; total: number }> {
    const params: unknown[] = [cursoId];
    let donde = 'v.curso_id = $1';
    if (!alcance.sinLimite) {
      params.push(alcance.sucursalIds);
      donde += ` AND v.sucursal_id = ANY($${params.length})`;
    }
    if (filtros.search) {
      params.push(patronBusqueda(filtros.search));
      donde += ` AND (concat_ws(' ', u.nombres, u.apellido_paterno, u.apellido_materno) ILIKE $${params.length}
                      OR u.numero_empleado ILIKE $${params.length})`;
    }
    const desde = `FROM v_cursos_asignados v
       JOIN empleados e ON e.id = v.empleado_id
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = v.sucursal_id
       JOIN empresas em ON em.id = v.empresa_id
       JOIN puestos p ON p.id = e.puesto_id
       JOIN areas ar ON ar.id = p.area_id
       WHERE ${donde}`;

    const [{ total }] = await this.dataSource.query(`SELECT count(*)::int AS total ${desde}`, params);
    const asignados: EmpleadoAsignado[] = await this.dataSource.query(
      `SELECT e.id AS "empleadoId", u.nombres, u.apellido_paterno AS "apellidoPaterno", u.apellido_materno AS "apellidoMaterno",
              u.numero_empleado AS "numeroEmpleado", s.nombre AS sucursal, em.nombre AS empresa, p.nombre AS puesto,
              ar.nombre AS area, v.asignado_en AS "asignadoEn", to_char(v.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
              ARRAY(SELECT d.id FROM cursos_destinos d
                    WHERE d.curso_id = v.curso_id AND ${DESTINO_COINCIDE}
                    ORDER BY d.creado_en) AS "destinoIds"
       ${desde}
       ORDER BY u.apellido_paterno, u.nombres, e.id
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, filtros.offset, filtros.limit],
    );
    return { asignados, total };
  }

  //los cursos publicados que recibe un empleado (por su usuario), obligatorios y proximos a vencer primero
  async cursosDeEmpleado(
    usuarioId: string,
    filtros: FiltroCursosDelEmpleado,
    zonaHoraria: string,
  ): Promise<{ cursos: CursoDelEmpleado[]; total: number }> {
    const params: unknown[] = [usuarioId, zonaHoraria];
    let donde = 'e.usuario_id = $1';
    if (filtros.cursoId) {
      params.push(filtros.cursoId);
      donde += ` AND v.curso_id = $${params.length}`;
    }
    if (filtros.search) {
      params.push(patronBusqueda(filtros.search));
      donde += ` AND c.titulo ILIKE $${params.length}`;
    }
    if (filtros.obligatorio) donde += ' AND c.es_obligatorio';
    if (filtros.porVencer) donde += ` AND v.fecha_limite >= hoy.dia AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id)`;
    if (filtros.completados) donde += ` AND EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id)`;
    if (filtros.pendientes) donde += ` AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id)`;
    if (filtros.enProceso) {
      donde += ` AND coalesce(v.fecha_limite >= hoy.dia, true) AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id)
                 AND EXISTS (SELECT 1 FROM progreso_materiales pm
                             JOIN materiales m ON m.id = pm.material_id AND m.activo
                             JOIN temas t ON t.id = m.tema_id AND t.activo
                             WHERE t.curso_id = v.curso_id AND pm.empleado_id = v.empleado_id AND pm.completado_en IS NOT NULL)`;
    }
    //hoy en la zona de la plataforma, no en la del servidor
    const desde = `FROM v_cursos_asignados v
       JOIN empleados e ON e.id = v.empleado_id
       JOIN cursos c ON c.id = v.curso_id
       CROSS JOIN (SELECT (now() AT TIME ZONE $2)::date AS dia) hoy
       WHERE ${donde}`;

    const [{ total }] = await this.dataSource.query(`SELECT count(*)::int AS total ${desde}`, params);
    const cursos: CursoDelEmpleado[] = await this.dataSource.query(
      `SELECT c.id, c.titulo, c.descripcion, c.imagen_archivo_id AS "imagenArchivoId",
              c.duracion_horas::float AS "duracionHoras", c.es_obligatorio AS "esObligatorio",
              to_char(v.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite", v.asignado_en AS "asignadoEn",
              (SELECT count(*)::int FROM temas t WHERE t.curso_id = c.id AND t.activo) AS temas,
              coalesce(v.fecha_limite < hoy.dia, false) AS vencido,
              EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id) AS completado
       ${desde}
       ORDER BY EXISTS (SELECT 1 FROM certificados ce WHERE ce.empleado_id = v.empleado_id AND ce.curso_id = v.curso_id), c.es_obligatorio DESC, v.fecha_limite ASC NULLS LAST, v.asignado_en DESC NULLS LAST, c.titulo, c.id
       OFFSET $${params.length + 1} LIMIT $${params.length + 2}`,
      [...params, filtros.offset, filtros.limit],
    );
    return { cursos, total };
  }

  //si un empleado (por su usuario) recibe hoy el curso; solo cursos publicados
  async empleadoTieneCurso(usuarioId: string, cursoId: string): Promise<boolean> {
    const [fila] = await this.dataSource.query(
      `SELECT 1 FROM v_cursos_asignados v JOIN empleados e ON e.id = v.empleado_id
       WHERE e.usuario_id = $1 AND v.curso_id = $2 LIMIT 1`,
      [usuarioId, cursoId],
    );
    return Boolean(fila);
  }

  //de esos cursos, los que el empleado recibe hoy por algun destino; solo cursos publicados
  async cursosQueRecibe(empleadoId: string, cursoIds: string[]): Promise<string[]> {
    if (cursoIds.length === 0) return [];
    const filas: { cursoId: string }[] = await this.dataSource.query(
      `SELECT DISTINCT curso_id AS "cursoId" FROM v_cursos_asignados WHERE empleado_id = $1 AND curso_id = ANY($2)`,
      [empleadoId, cursoIds],
    );
    return filas.map((f) => f.cursoId);
  }

  //si algun destino del curso llega a alguna de esas sucursales, en cualquier estado del curso
  async llegaASucursales(cursoId: string, sucursalIds: string[]): Promise<boolean> {
    if (sucursalIds.length === 0) return false;
    const [fila] = await this.dataSource.query(
      `SELECT 1 FROM cursos_destinos d JOIN sucursales s ON ${DESTINO_LLEGA_A_SUCURSAL}
       WHERE d.curso_id = $1 AND s.id = ANY($2) LIMIT 1`,
      [cursoId, sucursalIds],
    );
    return Boolean(fila);
  }
}

//condiciones del filtro con sus parametros, numerados desde `desde`
function condiciones(filtro: FiltroAsignaciones, columnaCurso: string, desde: number): { sql: string; params: string[] } {
  const columnas: [string | undefined, string][] = [
    [filtro.cursoId, columnaCurso],
    [filtro.empleadoId, 'e.id'],
    [filtro.usuarioId, 'e.usuario_id'],
    [filtro.sucursalId, 's.id'],
    [filtro.empresaId, 's.empresa_id'],
    [filtro.puestoId, 'p.id'],
  ];
  const params: string[] = [];
  let sql = '';
  for (const [valor, columna] of columnas) {
    if (valor === undefined) continue;
    params.push(valor);
    sql += ` AND ${columna} = $${desde + params.length - 1}`;
  }
  return { sql, params };
}
