import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import type { DashboardFiltrosDto, Periodo } from './dto/dashboard.dto.js';
import type { NivelDesglose } from './dto/desglose.dto.js';
import { asignaciones, CERTIFICADOS, COLUMNAS_ASIGNACION, COLUMNAS_CERTIFICADO, COLUMNAS_INTENTO, condiciones, EMPLEADOS_ACTIVOS, INTENTOS, rango } from './dashboard.sql.js';

//la columna del eje en cada fuente: asignaciones, empleados activos y certificados o intentos (con su sucursal en sx)
const EJES: Record<NivelDesglose, { asig: string; emp: string; otros: string; tabla: string }> = {
  empresa: { asig: 'empresa_id', emp: 's.empresa_id', otros: 'sx.empresa_id', tabla: 'empresas' },
  marca: { asig: 'marca_id', emp: 's.marca_id', otros: 'sx.marca_id', tabla: 'marcas' },
  sucursal: { asig: 'sucursal_id', emp: 's.id', otros: 'sx.id', tabla: 'sucursales' },
  area: { asig: 'area_id', emp: 'p.area_id', otros: 'p.area_id', tabla: 'areas' },
  puesto: { asig: 'puesto_id', emp: 'e.puesto_id', otros: 'e.puesto_id', tabla: 'puestos' },
};

export interface FilaDesglose {
  id: string;
  nombre: string;
  obligatorias: number;
  obligatoriasCompletadas: number;
  vencidas: number;
  empleados: number;
  participantes: number;
  certificados: number;
  horas: number;
  primerosIntentos: number;
  aprobadosPrimerIntento: number;
  promedioCalificacion: number | null;
  intentosCalificados: number;
}

//empresa y marca son el nivel mas grueso; una no es mas fina que la otra
const PROFUNDIDAD: Record<NivelDesglose, number> = { empresa: 0, marca: 0, sucursal: 1, area: 2, puesto: 3 };

//el eje no se filtra por si mismo ni por los niveles mas finos, solo por los mas gruesos
function sinEje(f: DashboardFiltrosDto, nivel: NivelDesglose): DashboardFiltrosDto {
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

//cumplimiento, participacion, certificados y calificaciones agrupados por empresa, marca, sucursal, area o puesto.
//solo grupos con empleados activos en el alcance; los consolidados suman conteos, no promedian porcentajes
@Injectable()
export class DesgloseRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async porNivel(nivel: NivelDesglose, f: DashboardFiltrosDto, alcance: Alcance, zonaHoraria: string, periodo: Periodo): Promise<FilaDesglose[]> {
    const eje = EJES[nivel];
    const filtro = sinEje(f, nivel);
    const params: unknown[] = [zonaHoraria];
    const dondeAsig = condiciones(filtro, alcance, params, COLUMNAS_ASIGNACION);
    const dondeEmp = condiciones(filtro, alcance, params, { sucursal: 'u.sucursal_id', area: 'p.area_id', puesto: 'e.puesto_id' });
    const dondeCert = condiciones(filtro, alcance, params, COLUMNAS_CERTIFICADO);
    const certEnPeriodo = rango('ce.emitido_en', periodo, params);
    const dondeIntentos = condiciones(filtro, alcance, params, COLUMNAS_INTENTO);
    const intentosEnPeriodo = rango('i.finalizado_en', periodo, params);
    return this.dataSource.query(
      `WITH ${asignaciones(dondeAsig)},
       emp AS (SELECT ${eje.emp} AS id, count(*)::int AS empleados ${EMPLEADOS_ACTIVOS} WHERE ${dondeEmp} GROUP BY 1),
       por_asig AS (
         SELECT ${eje.asig} AS id,
                count(*) FILTER (WHERE es_obligatorio)::int AS obligatorias,
                count(*) FILTER (WHERE es_obligatorio AND completada)::int AS completadas,
                count(*) FILTER (WHERE NOT completada AND fuera_de_plazo)::int AS vencidas,
                count(DISTINCT empleado_id) FILTER (WHERE iniciada OR completada)::int AS participantes
         FROM asig GROUP BY 1
       ),
       cert AS (
         SELECT ${eje.otros} AS id, count(*)::int AS certificados, coalesce(sum(ce.duracion_horas), 0)::float AS horas
         ${CERTIFICADOS} JOIN sucursales sx ON sx.id = u.sucursal_id
         WHERE ${dondeCert} AND ${certEnPeriodo}
         GROUP BY 1
       ),
       intento AS (
         SELECT ${eje.otros} AS id,
                count(*) FILTER (WHERE i.numero = 1)::int AS primeros,
                count(*) FILTER (WHERE i.numero = 1 AND i.aprobado)::int AS aprobados,
                avg(i.calificacion)::float AS promedio,
                count(*)::int AS intentos
         ${INTENTOS} JOIN sucursales sx ON sx.id = u.sucursal_id
         WHERE i.finalizado_en IS NOT NULL AND ${dondeIntentos} AND ${intentosEnPeriodo}
         GROUP BY 1
       )
       SELECT t.id, t.nombre,
              coalesce(pa.obligatorias, 0) AS obligatorias,
              coalesce(pa.completadas, 0) AS "obligatoriasCompletadas",
              coalesce(pa.vencidas, 0) AS vencidas,
              emp.empleados,
              coalesce(pa.participantes, 0) AS participantes,
              coalesce(ce.certificados, 0) AS certificados,
              coalesce(ce.horas, 0) AS horas,
              coalesce(it.primeros, 0) AS "primerosIntentos",
              coalesce(it.aprobados, 0) AS "aprobadosPrimerIntento",
              it.promedio AS "promedioCalificacion",
              coalesce(it.intentos, 0) AS "intentosCalificados"
       FROM ${eje.tabla} t
       JOIN emp ON emp.id = t.id
       LEFT JOIN por_asig pa ON pa.id = t.id
       LEFT JOIN cert ce ON ce.id = t.id
       LEFT JOIN intento it ON it.id = t.id
       ORDER BY t.nombre, t.id`,
      params,
    );
  }
}
