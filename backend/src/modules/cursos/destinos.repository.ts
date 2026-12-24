import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { type EntityManager, In, IsNull, Not, type Repository } from 'typeorm';
import { DESTINO_COINCIDE, PERSONAS, personasComoJson } from '../asignaciones/personas.sql.js';
import { type ElementoSab, nombreCompleto, type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import { CursoDestino, type TipoDestino } from './entities/curso-destino.entity.js';

interface Ref {
  id: number;
  nombre: string;
}

//un destino con los nombres que tiene en SAB lo que eligio quien lo creo y a cuantas personas llega
export interface DestinoDetalle {
  id: string;
  cursoId: string;
  tipo: TipoDestino;
  empresa: Ref | null;
  marca: Ref | null;
  sucursal: (Ref & { empresa: string }) | null;
  //sucursalId null = la persona ya no esta en SAB
  empleado: { sabUsuarioId: number; nombre: string; numeroEmpleado: string; sucursalId: number | null } | null;
  area: Ref | null;
  puesto: Ref | null;
  diasParaCompletar: number | null;
  empleados: number;
  creadoEn: Date;
  creadoPor: string;
  deSuperusuario: boolean;
}

//un empleado al que el curso le llega por mas de un destino
export interface EmpleadoRepetido {
  sabUsuarioId: number;
  nombre: string;
  numeroEmpleado: string;
  sucursal: string;
  destinoIds: string[];
}

interface FilaDestino {
  id: string;
  cursoId: string;
  tipo: TipoDestino;
  empresaId: number | null;
  marcaId: number | null;
  sucursalId: number | null;
  sabUsuarioId: number | null;
  areaId: number | null;
  puestoId: number | null;
  diasParaCompletar: number | null;
  empleados: number;
  creadoEn: Date;
  creadoPorSabId: number;
  deSuperusuario: boolean;
}

//SAB desactiva y no borra, asi que no deberia pasar
const SIN_SAB = 'No disponible en SAB';

@Injectable()
export class DestinosRepository {
  constructor(
    @InjectRepository(CursoDestino) private readonly repo: Repository<CursoDestino>,
    private readonly sab: SabRepository,
  ) {}

  //de las personas recibidas se cuenta a cuantas llega, aunque el curso siga en borrador:
  //asi se ve a cuantas llegara al publicarlo
  listarPorCurso(cursoId: string, personas: PersonaSab[]): Promise<DestinoDetalle[]> {
    return this.consultar('d.curso_id = $2', cursoId, personas);
  }

  async buscarDetalle(id: string, personas: PersonaSab[]): Promise<DestinoDetalle | null> {
    const [destino] = await this.consultar('d.id = $2', id, personas);
    return destino ?? null;
  }

  //de las personas recibidas, las que tienen el curso por mas de un destino: las primeras del limite y el total
  async repetidos(cursoId: string, personas: PersonaSab[], limite: number): Promise<{ empleados: EmpleadoRepetido[]; total: number }> {
    const filas: { sabUsuarioId: number; destinoIds: string[]; total: number }[] = await this.repo.query(
      `WITH ${PERSONAS}
       SELECT p.sab_usuario_id AS "sabUsuarioId", array_agg(d.id ORDER BY d.creado_en) AS "destinoIds", count(*) OVER ()::int AS total
       FROM personas p JOIN cursos_destinos d ON d.curso_id = $2 AND ${DESTINO_COINCIDE}
       GROUP BY p.sab_usuario_id, p.orden
       HAVING count(*) > 1
       ORDER BY p.orden
       LIMIT $3`,
      [personasComoJson(personas), cursoId, limite],
    );
    const porId = new Map(personas.map((p) => [p.idUsuario, p]));
    const empleados = filas.map(({ sabUsuarioId, destinoIds }) => {
      const persona = porId.get(sabUsuarioId)!;
      return { sabUsuarioId, nombre: nombreCompleto(persona), numeroEmpleado: String(persona.noEmpleado), sucursal: persona.sucursal, destinoIds };
    });
    return { empleados, total: filas[0]?.total ?? 0 };
  }

  crear(datos: Partial<CursoDestino>, manager: EntityManager): Promise<CursoDestino> {
    return manager.save(manager.create(CursoDestino, datos));
  }

  async actualizar(id: string, datos: Partial<CursoDestino>, manager: EntityManager): Promise<void> {
    await manager.update(CursoDestino, { id }, datos);
  }

  async eliminar(id: string, manager: EntityManager): Promise<void> {
    await manager.delete(CursoDestino, { id });
  }

  async cambiarDias(ids: string[], dias: number, manager: EntityManager): Promise<void> {
    await manager.update(CursoDestino, { id: In(ids) }, { diasParaCompletar: dias });
  }

  //un curso usa fecha fija o dias por destino, nunca las dos
  async hayConDias(cursoId: string): Promise<boolean> {
    return this.repo.existsBy({ cursoId, diasParaCompletar: Not(IsNull()) });
  }

  private async consultar(donde: string, id: string, personas: PersonaSab[]): Promise<DestinoDetalle[]> {
    const filas: FilaDestino[] = await this.repo.query(
      `WITH ${PERSONAS}
       SELECT d.id, d.curso_id AS "cursoId", d.tipo, d.sab_empresa_id AS "empresaId", d.sab_marca_id AS "marcaId",
              d.sab_sucursal_id AS "sucursalId", de.sab_usuario_id AS "sabUsuarioId", d.sab_departamento_id AS "areaId",
              d.sab_puesto_id AS "puestoId", d.dias_para_completar AS "diasParaCompletar", d.creado_en AS "creadoEn",
              cr.sab_usuario_id AS "creadoPorSabId", cr.es_superusuario AS "deSuperusuario",
              (SELECT count(*)::int FROM personas p WHERE ${DESTINO_COINCIDE}) AS empleados
       FROM cursos_destinos d
       JOIN usuarios cr ON cr.id = d.creado_por
       LEFT JOIN usuarios de ON de.id = d.empleado_id
       WHERE ${donde}
       ORDER BY d.creado_en, d.id`,
      [personasComoJson(personas), id],
    );
    return this.conNombres(filas);
  }

  //solo se leen los catalogos que algun destino usa
  private async conNombres(filas: FilaDestino[]): Promise<DestinoDetalle[]> {
    const catalogo = async <T extends ElementoSab>(campo: keyof FilaDestino, listar: () => Promise<T[]>): Promise<Map<number, T>> =>
      new Map(filas.some((f) => f[campo] !== null) ? (await listar()).map((e) => [e.id, e]) : []);
    const [sucursales, marcas, areas, puestos, personas] = await Promise.all([
      catalogo('sucursalId', () => this.sab.listarSucursales()),
      catalogo('marcaId', () => this.sab.listarMarcas()),
      catalogo('areaId', () => this.sab.listarDepartamentos()),
      catalogo('puestoId', () => this.sab.listarPuestos()),
      this.sab.buscarPersonas([...new Set(filas.flatMap((f) => [f.creadoPorSabId, f.sabUsuarioId]).filter((id) => id !== null))]),
    ]);
    //tambien la empresa de cada sucursal
    const conEmpresa = filas.some((f) => f.empresaId !== null || f.sucursalId !== null);
    const empresas = new Map(conEmpresa ? (await this.sab.listarEmpresas()).map((e) => [e.id, e]) : []);
    const porId = new Map(personas.map((p) => [p.idUsuario, p]));
    const ref = (id: number | null, de: Map<number, ElementoSab>): Ref | null => (id === null ? null : { id, nombre: de.get(id)?.nombre ?? SIN_SAB });

    return filas.map((f) => {
      const sucursal = ref(f.sucursalId, sucursales);
      const empresaDeSucursal = empresas.get(sucursales.get(f.sucursalId ?? 0)?.idEmpresa ?? 0);
      const persona = f.sabUsuarioId === null ? undefined : porId.get(f.sabUsuarioId);
      const creador = porId.get(f.creadoPorSabId);
      return {
        id: f.id,
        cursoId: f.cursoId,
        tipo: f.tipo,
        empresa: ref(f.empresaId, empresas),
        marca: ref(f.marcaId, marcas),
        sucursal: sucursal && { ...sucursal, empresa: empresaDeSucursal?.nombre ?? SIN_SAB },
        empleado:
          f.sabUsuarioId === null
            ? null
            : {
                sabUsuarioId: f.sabUsuarioId,
                nombre: persona ? nombreCompleto(persona) : SIN_SAB,
                numeroEmpleado: persona ? String(persona.noEmpleado) : '',
                sucursalId: persona?.idSucursal ?? null,
              },
        area: ref(f.areaId, areas),
        puesto: ref(f.puestoId, puestos),
        diasParaCompletar: f.diasParaCompletar,
        empleados: f.empleados,
        creadoEn: f.creadoEn,
        creadoPor: creador ? nombreCompleto(creador) : SIN_SAB,
        deSuperusuario: f.deSuperusuario,
      };
    });
  }
}
