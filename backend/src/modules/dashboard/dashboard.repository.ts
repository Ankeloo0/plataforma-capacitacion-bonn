import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';
import { condiciones, rango, asignaciones, EMPLEADOS_ACTIVOS, CERTIFICADOS, INTENTOS, COLUMNAS_ASIGNACION, COLUMNAS_CERTIFICADO, COLUMNAS_INTENTO } from './dashboard.sql.js';

export interface EstadoAsignaciones {
  obligatorias: number;
  obligatoriasCompletadas: number;
  total: number;
  completadas: number;
  vencidas: number;
  empleadosConVencidas: number;
  sinIniciar: number;
  enProceso: number;
  cursos: number;
}

@Injectable()
export class DashboardRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //vencida: no completada y con la fecha limite ya pasada; tambien cuenta como sin iniciar o en proceso
  async estadoAsignaciones(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string): Promise<EstadoAsignaciones> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_ASIGNACION);
    const [fila]: EstadoAsignaciones[] = await this.dataSource.query(
      `WITH ${asignaciones(donde)}
       SELECT count(*) FILTER (WHERE es_obligatorio)::int AS obligatorias,
              count(*) FILTER (WHERE es_obligatorio AND completada)::int AS "obligatoriasCompletadas",
              count(*)::int AS total,
              count(*) FILTER (WHERE completada)::int AS completadas,
              count(*) FILTER (WHERE NOT completada AND fuera_de_plazo)::int AS vencidas,
              count(DISTINCT empleado_id) FILTER (WHERE NOT completada AND fuera_de_plazo)::int AS "empleadosConVencidas",
              count(*) FILTER (WHERE NOT completada AND NOT iniciada)::int AS "sinIniciar",
              count(*) FILTER (WHERE NOT completada AND iniciada)::int AS "enProceso",
              count(DISTINCT curso_id)::int AS cursos
       FROM asig`,
      params,
    );
    return fila;
  }

  async contexto(f: DashboardFiltrosDto, alcance: Alcance): Promise<{ empleados: number; areas: number }> {
    const params: unknown[] = [];
    const donde = condiciones(f, alcance, params, { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id' });
    const [fila]: { empleados: number; areas: number }[] = await this.dataSource.query(
      `SELECT count(*)::int AS empleados, count(DISTINCT p.area_id)::int AS areas ${EMPLEADOS_ACTIVOS} WHERE ${donde}`,
      params,
    );
    return fila;
  }

  //de los empleados dados de baja tambien cuentan: su capacitacion ocurrio
  async certificados(
    f: DashboardFiltrosDto,
    alcance: Alcance,
    zonaHoraria: string,
    periodos: [Periodo, Periodo],
  ): Promise<{ actual: number; anterior: number; horasActual: number; horasAnterior: number }> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    const actual = rango('ce.emitido_en', periodos[0], params);
    const anterior = rango('ce.emitido_en', periodos[1], params);
    const [fila] = await this.dataSource.query(
      `SELECT count(*) FILTER (WHERE ${actual})::int AS actual,
              count(*) FILTER (WHERE ${anterior})::int AS anterior,
              coalesce(sum(ce.duracion_horas) FILTER (WHERE ${actual}), 0)::float AS "horasActual",
              coalesce(sum(ce.duracion_horas) FILTER (WHERE ${anterior}), 0)::float AS "horasAnterior"
       ${CERTIFICADOS} WHERE ${donde}`,
      params,
    );
    return fila;
  }

  async primerIntento(
    f: DashboardFiltrosDto,
    alcance: Alcance,
    zonaHoraria: string,
    periodos: [Periodo, Periodo],
  ): Promise<{ aprobados: number; total: number; aprobadosAnterior: number; totalAnterior: number }> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_INTENTO);
    const actual = rango('i.finalizado_en', periodos[0], params);
    const anterior = rango('i.finalizado_en', periodos[1], params);
    const [fila] = await this.dataSource.query(
      `SELECT count(*) FILTER (WHERE ${actual} AND i.aprobado)::int AS aprobados,
              count(*) FILTER (WHERE ${actual})::int AS total,
              count(*) FILTER (WHERE ${anterior} AND i.aprobado)::int AS "aprobadosAnterior",
              count(*) FILTER (WHERE ${anterior})::int AS "totalAnterior"
       ${INTENTOS} WHERE i.numero = 1 AND i.finalizado_en IS NOT NULL AND ${donde}`,
      params,
    );
    return fila;
  }

  //dias entre la primera consulta de un material del curso y el certificado.
  //sin consultas (aprobo sin abrir nada) no se cuenta
  async diasParaCompletar(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, periodo: Periodo): Promise<number | null> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    const enPeriodo = rango('ce.emitido_en', periodo, params);
    const [{ dias }]: { dias: number | null }[] = await this.dataSource.query(
      `SELECT avg(extract(epoch FROM ce.emitido_en - pc.primera) / 86400)::float AS dias
       ${CERTIFICADOS}
       JOIN LATERAL (SELECT min(pm.primera_consulta_en) AS primera
                     FROM progreso_materiales pm JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                     WHERE t.curso_id = ce.curso_id AND pm.empleado_id = ce.empleado_id) pc ON pc.primera IS NOT NULL
       WHERE ${donde} AND ${enPeriodo}`,
      params,
    );
    return dias;
  }

  //los cursos que mas tardan en completarse en el periodo
  async cursosMasLentos(
    f: DashboardFiltrosDto,
    alcance: Alcance,
    zonaHoraria: string,
    periodo: Periodo,
    limite: number,
  ): Promise<{ id: string; titulo: string; diasPromedio: number; certificados: number }[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    const enPeriodo = rango('ce.emitido_en', periodo, params);
    params.push(limite);
    return this.dataSource.query(
      `SELECT c.id, c.titulo, avg(extract(epoch FROM ce.emitido_en - pc.primera) / 86400)::float AS "diasPromedio",
              count(*)::int AS certificados
       ${CERTIFICADOS}
       JOIN cursos c ON c.id = ce.curso_id
       JOIN LATERAL (SELECT min(pm.primera_consulta_en) AS primera
                     FROM progreso_materiales pm JOIN materiales m ON m.id = pm.material_id JOIN temas t ON t.id = m.tema_id
                     WHERE t.curso_id = ce.curso_id AND pm.empleado_id = ce.empleado_id) pc ON pc.primera IS NOT NULL
       WHERE ${donde} AND ${enPeriodo}
       GROUP BY c.id, c.titulo
       ORDER BY "diasPromedio" DESC, c.titulo
       LIMIT $${params.length}`,
      params,
    );
  }

  //los 12 meses que terminan en el mes de `hasta`, con los meses sin certificados en cero
  async porMes(f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, hasta: string): Promise<{ mes: string; certificados: number; horas: number }[]> {
    const params: unknown[] = [zonaHoraria];
    const donde = condiciones(f, alcance, params, COLUMNAS_CERTIFICADO);
    params.push(hasta);
    return this.dataSource.query(
      `WITH meses AS (
         SELECT generate_series(date_trunc('month', $${params.length}::date) - interval '11 months',
                                date_trunc('month', $${params.length}::date), interval '1 month')::date AS inicio
       ),
       cf AS (SELECT ce.emitido_en, ce.duracion_horas ${CERTIFICADOS} WHERE ${donde})
       SELECT to_char(m.inicio, 'YYYY-MM') AS mes,
              count(cf.emitido_en)::int AS certificados,
              coalesce(sum(cf.duracion_horas), 0)::float AS horas
       FROM meses m
       LEFT JOIN cf ON cf.emitido_en >= m.inicio::timestamp AT TIME ZONE $1
                   AND cf.emitido_en < (m.inicio + interval '1 month')::timestamp AT TIME ZONE $1
       GROUP BY m.inicio
       ORDER BY m.inicio`,
      params,
    );
  }

  //lo que se puede elegir en los filtros: catalogo activo y los cursos con datos en el alcance
  async opciones(f: DashboardFiltrosDto, alcance: Alcance): Promise<{
    areas: { id: string; nombre: string }[];
    puestos: { id: string; nombre: string; areaId: string }[];
    cursos: { id: string; titulo: string }[];
  }> {
    //los cursos siguen al area y al puesto elegidos; el curso elegido no se filtra a si mismo
    const paramsCursos: unknown[] = [];
    const sinCurso: DashboardFiltrosDto = {
      empresaId: f.empresaId,
      marcaId: f.marcaId,
      sucursalId: f.sucursalId,
      areaId: f.areaId,
      puestoId: f.puestoId,
    };
    const enAsignaciones = condiciones(sinCurso, alcance, paramsCursos, COLUMNAS_ASIGNACION);
    const conCertificados = condiciones(sinCurso, alcance, paramsCursos, COLUMNAS_CERTIFICADO);
    const [areas, puestos, cursos] = await Promise.all([
      this.dataSource.query(`SELECT id, nombre FROM areas WHERE activo ORDER BY nombre, id`),
      this.dataSource.query(`SELECT id, nombre, area_id AS "areaId" FROM puestos WHERE activo ORDER BY nombre, id`),
      this.dataSource.query(
        `SELECT c.id, c.titulo FROM cursos c
         WHERE EXISTS (SELECT 1 FROM v_cursos_asignados v JOIN empleados e ON e.id = v.empleado_id JOIN puestos p ON p.id = e.puesto_id
                       WHERE v.curso_id = c.id AND ${enAsignaciones})
            OR EXISTS (SELECT 1 ${CERTIFICADOS} WHERE ce.curso_id = c.id AND ${conCertificados})
         ORDER BY c.titulo, c.id`,
        paramsCursos,
      ),
    ]);
    return { areas, puestos, cursos };
  }
}
