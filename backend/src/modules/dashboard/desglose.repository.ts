import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import { PERSONAS, personasComoJson } from '../asignaciones/personas.sql.js';
import type { PersonaSab } from '../sab/sab.repository.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';
import type { NivelDesglose } from './dto/desglose.dto.js';
import { asignaciones, CERTIFICADOS, CURSO_DE_EVALUACION, delCurso, INTENTOS, rango } from './dashboard.sql.js';

//la columna de cada nivel en personas, y su id y nombre en SAB
const EJES: Record<NivelDesglose, { columna: string; id: keyof PersonaSab; nombre: keyof PersonaSab }> = {
  empresa: { columna: 'p.empresa_id', id: 'idEmpresa', nombre: 'empresa' },
  marca: { columna: 'p.marca_id', id: 'idMarca', nombre: 'marca' },
  sucursal: { columna: 'p.sucursal_id', id: 'idSucursal', nombre: 'sucursal' },
  area: { columna: 'p.departamento_id', id: 'idDepartamento', nombre: 'departamento' },
  puesto: { columna: 'p.puesto_id', id: 'idPuesto', nombre: 'puesto' },
};

interface EstadoDeGrupo {
  id: number;
  empleados: number;
  obligatorias: number;
  obligatoriasCompletadas: number;
  vencidas: number;
  participantes: number;
}

interface FlujoDeGrupo {
  id: number;
  certificados: number;
  horas: number;
  primerosIntentos: number;
  aprobadosPrimerIntento: number;
  promedioCalificacion: number | null;
  intentosCalificados: number;
}

export type FilaDesglose = EstadoDeGrupo & FlujoDeGrupo & { nombre: string };

//empresa y marca son el nivel mas grueso; una no es mas fina que la otra
const PROFUNDIDAD: Record<NivelDesglose, number> = { empresa: 0, marca: 0, sucursal: 1, area: 2, puesto: 3 };

//el eje no se filtra por si mismo ni por los niveles mas finos, solo por los mas gruesos
export function sinEje(f: DashboardFiltrosDto, nivel: NivelDesglose): DashboardFiltrosDto {
  const profundidad = PROFUNDIDAD[nivel];
  return {
    empresaId: nivel === 'empresa' ? undefined : f.empresaId,
    marcaId: nivel === 'marca' ? undefined : f.marcaId,
    sucursalId: profundidad <= 1 ? undefined : f.sucursalId,
    cursoId: f.cursoId,
    areaId: profundidad <= 2 ? undefined : f.areaId,
    puestoId: undefined,
  };
}

const SIN_FLUJO = { certificados: 0, horas: 0, primerosIntentos: 0, aprobadosPrimerIntento: 0, promedioCalificacion: null, intentosCalificados: 0 };

//une los dos conteos con el nombre del grupo en SAB
export function agruparPor(nivel: NivelDesglose, personas: PersonaSab[], estado: EstadoDeGrupo[], flujo: FlujoDeGrupo[]): FilaDesglose[] {
  const { id, nombre } = EJES[nivel];
  const nombres = new Map(personas.map((p) => [p[id] as number, p[nombre] as string]));
  const flujoPorId = new Map(flujo.map((fila) => [fila.id, fila]));
  return estado
    .map((fila) => ({ ...SIN_FLUJO, ...flujoPorId.get(fila.id), ...fila, nombre: nombres.get(fila.id)! }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es') || a.id - b.id);
}

//cumplimiento, participacion, certificados y calificaciones agrupados por empresa, marca, sucursal, area o puesto.
//solo grupos con empleados activos en el alcance; los consolidados suman conteos, no promedian porcentajes.
//quien no tiene area o puesto en SAB no entra en ese nivel
@Injectable()
export class DesgloseRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  //a hoy; solo personas activas
  async estado(nivel: NivelDesglose, personas: PersonaSab[], f: DashboardFiltrosDto, zonaHoraria: string): Promise<EstadoDeGrupo[]> {
    const { columna } = EJES[nivel];
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    return this.dataSource.query(
      `WITH ${asignaciones(f, params)},
       por_persona AS (
         SELECT sab_usuario_id,
                count(*) FILTER (WHERE es_obligatorio) AS obligatorias,
                count(*) FILTER (WHERE es_obligatorio AND completada) AS completadas,
                count(*) FILTER (WHERE NOT completada AND fuera_de_plazo) AS vencidas,
                bool_or(iniciada OR completada) AS participa
         FROM asig GROUP BY sab_usuario_id
       )
       SELECT ${columna} AS id,
              count(*)::int AS empleados,
              coalesce(sum(pp.obligatorias), 0)::int AS obligatorias,
              coalesce(sum(pp.completadas), 0)::int AS "obligatoriasCompletadas",
              coalesce(sum(pp.vencidas), 0)::int AS vencidas,
              count(*) FILTER (WHERE pp.participa)::int AS participantes
       FROM personas p LEFT JOIN por_persona pp ON pp.sab_usuario_id = p.sab_usuario_id
       WHERE ${columna} IS NOT NULL
       GROUP BY 1`,
      params,
    );
  }

  //del periodo; tambien cuentan las personas dadas de baja, porque su capacitacion ocurrio
  async flujo(
    nivel: NivelDesglose,
    personas: PersonaSab[],
    f: DashboardFiltrosDto,
    zonaHoraria: string,
    periodo: Periodo,
  ): Promise<FlujoDeGrupo[]> {
    const { columna } = EJES[nivel];
    const params: unknown[] = [personasComoJson(personas), zonaHoraria];
    const dondeCert = delCurso(f, 'ce.curso_id', params);
    const certEnPeriodo = rango('ce.emitido_en', periodo, params);
    const dondeIntentos = delCurso(f, CURSO_DE_EVALUACION, params);
    const intentosEnPeriodo = rango('i.finalizado_en', periodo, params);
    return this.dataSource.query(
      `WITH ${PERSONAS},
       cert AS (
         SELECT ${columna} AS id, count(*)::int AS certificados, sum(ce.duracion_horas)::float AS horas
         ${CERTIFICADOS}
         WHERE ${dondeCert} AND ${certEnPeriodo}
         GROUP BY 1
       ),
       intento AS (
         SELECT ${columna} AS id,
                count(*) FILTER (WHERE i.numero = 1)::int AS primeros,
                count(*) FILTER (WHERE i.numero = 1 AND i.aprobado)::int AS aprobados,
                avg(i.calificacion)::float AS promedio,
                count(*)::int AS intentos
         ${INTENTOS}
         WHERE i.finalizado_en IS NOT NULL AND ${dondeIntentos} AND ${intentosEnPeriodo}
         GROUP BY 1
       )
       SELECT id,
              coalesce(ce.certificados, 0) AS certificados,
              coalesce(ce.horas, 0) AS horas,
              coalesce(it.primeros, 0) AS "primerosIntentos",
              coalesce(it.aprobados, 0) AS "aprobadosPrimerIntento",
              it.promedio AS "promedioCalificacion",
              coalesce(it.intentos, 0) AS "intentosCalificados"
       FROM cert ce FULL JOIN intento it USING (id)
       WHERE id IS NOT NULL`,
      params,
    );
  }
}
