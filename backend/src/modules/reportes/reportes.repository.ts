import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { patronBusqueda } from '../../common/utils/busqueda.js';
import { condicionSucursales, type FiltroSucursales } from '../../common/utils/filtro-sucursales.js';
import {
  asignaciones,
  AVANCE,
  CERTIFICADOS,
  COLUMNAS_ASIGNACION,
  COLUMNAS_CERTIFICADO,
  COLUMNAS_INTENTO,
  condiciones,
  EMPLEADOS_ACTIVOS,
  INTENTOS,
  NOMBRE,
  rango,
} from '../dashboard/dashboard.sql.js';
import type { DashboardFiltrosDto, Periodo } from '../dashboard/dto/dashboard.dto.js';
import type { EmpleadoEncontradoDto } from './dto/reporte.dto.js';

export interface FilaAvanceEmpleado {
  numero: string | null;
  nombre: string;
  sucursal: string;
  area: string;
  puesto: string;
  asignados: number;
  completados: number;
  enProceso: number;
  sinIniciar: number;
  vencidos: number;
  avance: number | null;
}

export interface FilaIntento {
  numero: string | null;
  nombre: string;
  sucursal: string;
  curso: string;
  evaluacion: string;
  fecha: string;
  intento: number;
  calificacion: number;
  aprobado: boolean;
}

export interface FilaCurso {
  curso: string;
  asignados: number;
  completados: number;
  certificadosPeriodo: number;
  diasPromedio: number | null;
}

export interface FilaPendiente {
  numero: string | null;
  nombre: string;
  sucursal: string;
  puesto: string;
  curso: string;
  obligatorio: boolean;
  iniciada: boolean;
  fechaLimite: string | null;
  diasAtraso: number | null;
}

export interface FilaCertificado {
  folio: string;
  numero: string | null;
  nombre: string;
  sucursal: string;
  curso: string;
  fecha: string;
  horas: number;
  calificacion: number;
}

export interface DatosEmpleado {
  id: string;
  numero: string | null;
  nombre: string;
  empresa: string;
  marca: string | null;
  sucursal: string;
  area: string;
  puesto: string;
  fechaIngreso: string;
  activo: boolean;
}

export interface CursoDelEmpleado {
  curso: string;
  obligatorio: boolean;
  completada: boolean;
  iniciada: boolean;
  vencido: boolean;
  fechaLimite: string | null;
  avance: number;
}

export interface NombresDeFiltros {
  generadoPor: string;
  area: string | null;
  puesto: string | null;
  curso: string | null;
}

export interface SucursalIncluida {
  empresa: string;
  marca: string | null;
  sucursal: string;
}

const COLUMNAS_EMPLEADO = { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id' };

//consultas de los reportes de detalle; los resumenes salen de las del dashboard.
//limite: el servicio pide una fila de mas para saber si el reporte se pasa
@Injectable()
export class ReportesRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //una fila por empleado activo; con un curso elegido, solo quienes lo tienen asignado
  avanceEmpleados(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, limite: number): Promise<FilaAvanceEmpleado[]> {
    const params: unknown[] = [zonaHoraria];
    const dondeAsig = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    const dondeEmp = condiciones(f, alcance, params, COLUMNAS_EMPLEADO);
    params.push(f.cursoId ?? null, limite);
    return this.dataSource.query(
      `WITH ${asignaciones(dondeAsig)},
       ${AVANCE},
       por_empleado AS (
         SELECT a.empleado_id, count(*)::int AS asignados,
                count(*) FILTER (WHERE a.completada)::int AS completados,
                count(*) FILTER (WHERE NOT a.completada AND a.iniciada)::int AS en_proceso,
                count(*) FILTER (WHERE NOT a.completada AND NOT a.iniciada)::int AS sin_iniciar,
                count(*) FILTER (WHERE NOT a.completada AND a.fuera_de_plazo)::int AS vencidos,
                round(avg(av.avance))::int AS avance
         FROM asig a JOIN avance av ON av.empleado_id = a.empleado_id AND av.curso_id = a.curso_id
         GROUP BY a.empleado_id
       )
       SELECT u.numero_empleado AS numero, ${NOMBRE} AS nombre, s.nombre AS sucursal, ar.nombre AS area, p.nombre AS puesto,
              coalesce(pe.asignados, 0) AS asignados, coalesce(pe.completados, 0) AS completados,
              coalesce(pe.en_proceso, 0) AS "enProceso", coalesce(pe.sin_iniciar, 0) AS "sinIniciar",
              coalesce(pe.vencidos, 0) AS vencidos, pe.avance
       ${EMPLEADOS_ACTIVOS}
       JOIN areas ar ON ar.id = p.area_id
       LEFT JOIN por_empleado pe ON pe.empleado_id = e.id
       WHERE ${dondeEmp} AND ($${params.length - 1}::uuid IS NULL OR pe.empleado_id IS NOT NULL)
       ORDER BY s.nombre, nombre, e.id
       LIMIT $${params.length}`,
      params,
    );
  }

  //intentos finalizados en el periodo, el mas reciente primero
  resultadosEvaluaciones(
    f: DashboardFiltrosDto,
    alcance: Alcance,
    zonaHoraria: string,
    periodo: Periodo,
    incluirBajas: boolean,
    limite: number,
  ): Promise<FilaIntento[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_INTENTO);
    const enPeriodo = rango('i.finalizado_en', periodo, params);
    params.push(limite);
    return this.dataSource.query(
      `SELECT u.numero_empleado AS numero, ${NOMBRE} AS nombre, s.nombre AS sucursal, c.titulo AS curso, ev.titulo AS evaluacion,
              to_char(i.finalizado_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha, i.numero AS intento,
              i.calificacion::float AS calificacion, i.aprobado
       ${INTENTOS}
       JOIN cursos c ON c.id = coalesce(ev.curso_id, te.curso_id)
       JOIN sucursales s ON s.id = u.sucursal_id
       WHERE i.finalizado_en IS NOT NULL AND ${donde} AND ${enPeriodo} ${incluirBajas ? '' : 'AND u.activo'}
       ORDER BY i.finalizado_en DESC, nombre, i.id
       LIMIT $${params.length}`,
      params,
    );
  }

  //finalizacion a hoy y certificados del periodo; los cursos con asignaciones o con certificados en el periodo
  cursosCompletados(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, periodo: Periodo): Promise<FilaCurso[]> {
    const params: unknown[] = [zonaHoraria];
    const dondeAsig = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    const dondeCert = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    const enPeriodo = rango('ce.emitido_en', periodo, params);
    return this.dataSource.query(
      `WITH ${asignaciones(dondeAsig)},
       por_curso AS (
         SELECT curso_id, count(*)::int AS asignados, count(*) FILTER (WHERE completada)::int AS completados
         FROM asig GROUP BY curso_id
       ),
       cert AS (
         SELECT ce.curso_id, count(*)::int AS certificados,
                (avg(extract(epoch FROM ce.emitido_en - pc.primera) / 86400) FILTER (WHERE pc.primera IS NOT NULL))::float AS dias
         ${CERTIFICADOS}
         LEFT JOIN LATERAL (SELECT min(pm.primera_consulta_en) AS primera
                            FROM progreso_materiales pm JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                            WHERE t.curso_id = ce.curso_id AND pm.empleado_id = ce.empleado_id) pc ON true
         WHERE ${dondeCert} AND ${enPeriodo}
         GROUP BY ce.curso_id
       )
       SELECT c.titulo AS curso, coalesce(pc.asignados, 0) AS asignados, coalesce(pc.completados, 0) AS completados,
              coalesce(ct.certificados, 0) AS "certificadosPeriodo", ct.dias AS "diasPromedio"
       FROM cursos c
       LEFT JOIN por_curso pc ON pc.curso_id = c.id
       LEFT JOIN cert ct ON ct.curso_id = c.id
       WHERE pc.curso_id IS NOT NULL OR ct.curso_id IS NOT NULL
       ORDER BY c.titulo, c.id`,
      params,
    );
  }

  //asignaciones sin completar: primero las vencidas, de la mas atrasada a la menos
  pendientes(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, limite: number): Promise<FilaPendiente[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    params.push(limite);
    return this.dataSource.query(
      `WITH ${asignaciones(donde)}
       SELECT u.numero_empleado AS numero, ${NOMBRE} AS nombre, s.nombre AS sucursal, p.nombre AS puesto, c.titulo AS curso,
              a.es_obligatorio AS obligatorio, a.iniciada, to_char(a.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite",
              CASE WHEN a.fuera_de_plazo THEN hoy.dia - a.fecha_limite END AS "diasAtraso"
       FROM asig a
       CROSS JOIN hoy
       JOIN cursos c ON c.id = a.curso_id
       JOIN empleados e ON e.id = a.empleado_id
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN puestos p ON p.id = e.puesto_id
       JOIN sucursales s ON s.id = a.sucursal_id
       WHERE NOT a.completada
       ORDER BY a.fuera_de_plazo DESC, a.fecha_limite NULLS LAST, nombre, c.titulo, a.empleado_id
       LIMIT $${params.length}`,
      params,
    );
  }

  //nombre y curso salen del certificado: son los de cuando se emitio
  certificados(
    f: DashboardFiltrosDto,
    alcance: Alcance,
    zonaHoraria: string,
    periodo: Periodo,
    incluirBajas: boolean,
    limite: number,
  ): Promise<FilaCertificado[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    const enPeriodo = rango('ce.emitido_en', periodo, params);
    params.push(limite);
    return this.dataSource.query(
      `SELECT ce.folio, u.numero_empleado AS numero, ce.nombre_empleado AS nombre, s.nombre AS sucursal, ce.titulo_curso AS curso,
              to_char(ce.emitido_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha, ce.duracion_horas::float AS horas,
              ce.calificacion_final::float AS calificacion
       ${CERTIFICADOS}
       JOIN sucursales s ON s.id = u.sucursal_id
       WHERE ${donde} AND ${enPeriodo} ${incluirBajas ? '' : 'AND u.activo'}
       ORDER BY ce.emitido_en DESC, ce.folio
       LIMIT $${params.length}`,
      params,
    );
  }

  //por nombre o numero, en el alcance y con lo elegido en la barra superior; los activos primero
  buscarEmpleados(texto: string, f: FiltroSucursales, alcance: Alcance, limite: number): Promise<EmpleadoEncontradoDto[]> {
    const params: unknown[] = [patronBusqueda(texto)];
    const enAlcance = condicionSucursales('u.sucursal_id', f, alcance, params);
    params.push(limite);
    return this.dataSource.query(
      `SELECT e.id, u.numero_empleado AS numero, ${NOMBRE} AS nombre, s.nombre AS sucursal, u.activo
       FROM empleados e
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = u.sucursal_id
       WHERE (${NOMBRE} ILIKE $1 OR u.numero_empleado ILIKE $1) AND ${enAlcance}
       ORDER BY u.activo DESC, nombre, e.id
       LIMIT $${params.length}`,
      params,
    );
  }

  //tambien dados de baja: su historial sigue siendo consultable
  async empleado(id: string, alcance: Alcance): Promise<DatosEmpleado | null> {
    const params: unknown[] = [id];
    const enAlcance = condicionSucursales('u.sucursal_id', {}, alcance, params);
    const [fila]: DatosEmpleado[] = await this.dataSource.query(
      `SELECT e.id, u.numero_empleado AS numero, ${NOMBRE} AS nombre, em.nombre AS empresa, m.nombre AS marca, s.nombre AS sucursal,
              ar.nombre AS area, p.nombre AS puesto, to_char(e.fecha_ingreso, 'YYYY-MM-DD') AS "fechaIngreso", u.activo
       FROM empleados e
       JOIN usuarios u ON u.id = e.usuario_id
       JOIN sucursales s ON s.id = u.sucursal_id
       JOIN empresas em ON em.id = s.empresa_id
       LEFT JOIN marcas m ON m.id = s.marca_id
       JOIN puestos p ON p.id = e.puesto_id
       JOIN areas ar ON ar.id = p.area_id
       WHERE e.id = $1 AND ${enAlcance}`,
      params,
    );
    return fila ?? null;
  }

  //los cursos que recibe hoy; una baja ya no recibe ninguno
  cursosDelEmpleado(empleadoId: string, zonaHoraria: string): Promise<CursoDelEmpleado[]> {
    return this.dataSource.query(
      `WITH ${asignaciones('v.empleado_id = $2')},
       ${AVANCE}
       SELECT c.titulo AS curso, a.es_obligatorio AS obligatorio, a.completada, a.iniciada, a.fuera_de_plazo AS vencido,
              to_char(a.fecha_limite, 'YYYY-MM-DD') AS "fechaLimite", av.avance::int AS avance
       FROM asig a
       JOIN avance av ON av.empleado_id = a.empleado_id AND av.curso_id = a.curso_id
       JOIN cursos c ON c.id = a.curso_id
       ORDER BY c.titulo, c.id`,
      [zonaHoraria, empleadoId],
    );
  }

  intentosDelEmpleado(empleadoId: string, zonaHoraria: string): Promise<Omit<FilaIntento, 'numero' | 'nombre' | 'sucursal'>[]> {
    return this.dataSource.query(
      `SELECT c.titulo AS curso, ev.titulo AS evaluacion, to_char(i.finalizado_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha,
              i.numero AS intento, i.calificacion::float AS calificacion, i.aprobado
       FROM intentos i
       JOIN evaluaciones ev ON ev.id = i.evaluacion_id
       LEFT JOIN temas te ON te.id = ev.tema_id
       JOIN cursos c ON c.id = coalesce(ev.curso_id, te.curso_id)
       WHERE i.empleado_id = $2 AND i.finalizado_en IS NOT NULL
       ORDER BY i.finalizado_en DESC, i.id`,
      [zonaHoraria, empleadoId],
    );
  }

  certificadosDelEmpleado(empleadoId: string, zonaHoraria: string): Promise<Omit<FilaCertificado, 'numero' | 'nombre' | 'sucursal'>[]> {
    return this.dataSource.query(
      `SELECT folio, titulo_curso AS curso, to_char(emitido_en AT TIME ZONE $1, 'YYYY-MM-DD') AS fecha,
              duracion_horas::float AS horas, calificacion_final::float AS calificacion
       FROM certificados
       WHERE empleado_id = $2
       ORDER BY emitido_en DESC, folio`,
      [zonaHoraria, empleadoId],
    );
  }

  //para el encabezado: quien lo genera y los nombres de lo que se filtro
  async nombres(usuarioId: string, f: DashboardFiltrosDto): Promise<NombresDeFiltros> {
    const [fila]: NombresDeFiltros[] = await this.dataSource.query(
      `SELECT (SELECT ${NOMBRE} FROM usuarios u WHERE u.id = $1) AS "generadoPor",
              (SELECT nombre FROM areas WHERE id = $2) AS area,
              (SELECT nombre FROM puestos WHERE id = $3) AS puesto,
              (SELECT titulo FROM cursos WHERE id = $4) AS curso`,
      [usuarioId, f.areaId ?? null, f.puestoId ?? null, f.cursoId ?? null],
    );
    return fila;
  }

  //las sucursales que entran en el reporte: el alcance con lo elegido en la barra superior
  sucursalesIncluidas(f: DashboardFiltrosDto, alcance: Alcance): Promise<SucursalIncluida[]> {
    const params: unknown[] = [];
    const donde = condicionSucursales('s.id', f, alcance, params);
    return this.dataSource.query(
      `SELECT em.nombre AS empresa, m.nombre AS marca, s.nombre AS sucursal
       FROM sucursales s
       JOIN empresas em ON em.id = s.empresa_id
       LEFT JOIN marcas m ON m.id = s.marca_id
       WHERE ${donde}
       ORDER BY em.nombre, s.nombre, s.id`,
      params,
    );
  }
}
