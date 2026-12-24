import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { DashboardRepository } from './dashboard.repository.js';
import { agruparPor, DesgloseRepository, sinEje } from './desglose.repository.js';
import type {
  CursoTiempoDto,
  DashboardFiltrosDto,
  MesDashboardDto,
  OpcionesDashboardDto,
  Periodo,
  ResumenDashboardDto,
} from './dto/dashboard.dto.js';
import type { DesgloseDto, NivelDesglose } from './dto/desglose.dto.js';
import type { TipoLista } from './dto/listas.dto.js';
import { ListasRepository, type Pagina, type Paginada } from './listas.repository.js';
import { diasEntre, hoyEn, mesEnCurso, periodoAnterior } from './periodo.js';

//cinco anos: suficiente para comparar y evita consultas sin limite
const MAXIMO_DIAS = 5 * 366;
const CURSOS_MAS_LENTOS = 8;

@Injectable()
export class DashboardService {
  private readonly zonaHoraria: string;
  private readonly diasAntesDeVencer: number;

  constructor(
    private readonly sab: SabRepository,
    private readonly dashboardRepository: DashboardRepository,
    private readonly listasRepository: ListasRepository,
    private readonly desgloseRepository: DesgloseRepository,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    //la misma ventana que el aviso de curso por vencer
    this.diasAntesDeVencer = config.get<number>('notificaciones.diasAntesDeVencer', 7);
  }

  async resumen(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<ResumenDashboardDto> {
    this.exigirSucursalEnAlcance(f, actor);
    const periodo = this.periodo(f);
    const anterior = periodoAnterior(periodo);
    const personas = await this.personas(f, actor);
    const activas = personas.filter((p) => p.activo);
    const [estado, contexto, certificados, intentos, dias] = await Promise.all([
      this.dashboardRepository.estadoAsignaciones(activas, f, this.zonaHoraria),
      this.dashboardRepository.contexto(activas),
      this.dashboardRepository.certificados(personas, f, this.zonaHoraria, [periodo, anterior]),
      this.dashboardRepository.primerIntento(personas, f, this.zonaHoraria, [periodo, anterior]),
      this.dashboardRepository.diasParaCompletar(personas, f, this.zonaHoraria, periodo),
    ]);
    return {
      periodo,
      periodoAnterior: anterior,
      contexto: { empleadosActivos: contexto.empleados, cursosConAsignaciones: estado.cursos, areasConEmpleados: contexto.areas },
      cumplimientoObligatorios: { parte: estado.obligatoriasCompletadas, total: estado.obligatorias },
      vencidas: { asignaciones: estado.vencidas, empleados: estado.empleadosConVencidas },
      finalizacion: { parte: estado.completadas, total: estado.total },
      estados: { sinIniciar: estado.sinIniciar, enProceso: estado.enProceso, completadas: estado.completadas, vencidas: estado.vencidas },
      certificados: { actual: certificados.actual, anterior: certificados.anterior },
      horas: { actual: certificados.horasActual, anterior: certificados.horasAnterior },
      aprobacionPrimerIntento: {
        actual: { parte: intentos.aprobados, total: intentos.total },
        anterior: { parte: intentos.aprobadosAnterior, total: intentos.totalAnterior },
      },
      diasParaCompletar: dias === null ? null : Math.round(dias * 10) / 10,
    };
  }

  //empresa y marca comparan entre empresas: solo el superusuario
  async desglose(nivel: NivelDesglose, f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<DesgloseDto[]> {
    if ((nivel === 'empresa' || nivel === 'marca') && actor.rol !== ROLES.SUPERUSUARIO) {
      throw new ForbiddenException({ message: 'Solo el superusuario compara empresas y marcas.', code: 'NIVEL_NO_PERMITIDO' });
    }
    this.exigirSucursalEnAlcance(f, actor);
    const periodo = this.periodo(f);
    const filtro = sinEje(f, nivel);
    const personas = await this.personas(filtro, actor);
    const activas = personas.filter((p) => p.activo);
    const [estado, flujo] = await Promise.all([
      this.desgloseRepository.estado(nivel, activas, filtro, this.zonaHoraria),
      this.desgloseRepository.flujo(nivel, personas, filtro, this.zonaHoraria, periodo),
    ]);
    const filas = agruparPor(nivel, activas, estado, flujo);
    return filas.map((g) => ({
      id: g.id,
      nombre: g.nombre,
      cumplimientoObligatorios: { parte: g.obligatoriasCompletadas, total: g.obligatorias },
      vencidas: g.vencidas,
      participacion: { parte: g.participantes, total: g.empleados },
      certificados: g.certificados,
      horas: g.horas,
      aprobacionPrimerIntento: { parte: g.aprobadosPrimerIntento, total: g.primerosIntentos },
      promedioCalificacion: g.promedioCalificacion === null ? null : Math.round(g.promedioCalificacion * 10) / 10,
      intentosCalificados: g.intentosCalificados,
    }));
  }

  async tendencias(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<MesDashboardDto[]> {
    this.exigirSucursalEnAlcance(f, actor);
    const { hasta } = this.periodo(f);
    return this.dashboardRepository.porMes(await this.personas(f, actor), f, this.zonaHoraria, hasta);
  }

  async cursosMasLentos(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<CursoTiempoDto[]> {
    this.exigirSucursalEnAlcance(f, actor);
    const periodo = this.periodo(f);
    const personas = await this.personas(f, actor);
    const filas = await this.dashboardRepository.cursosMasLentos(personas, f, this.zonaHoraria, periodo, CURSOS_MAS_LENTOS);
    return filas.map((c) => ({ ...c, diasPromedio: Math.round(c.diasPromedio * 10) / 10 }));
  }

  //las listas para actuar, por paginas: cada una con sus filtros; solo la de reprobacion usa el periodo.
  //sin pagina, las 5 primeras
  async lista(tipo: TipoLista, f: DashboardFiltrosDto, actor: UsuarioSesion, pagina: Pagina = { limit: 5, offset: 0 }): Promise<Paginada<unknown>> {
    this.exigirSucursalEnAlcance(f, actor);
    const todas = await this.personas(f, actor);
    const activas = todas.filter((p) => p.activo);
    const repo = this.listasRepository;
    const z = this.zonaHoraria;
    //reprobacion y consultados cuentan lo que ya ocurrio: incluyen a quien esta de baja
    const consultas: Record<TipoLista, () => Promise<Paginada<unknown>>> = {
      'por-vencer': () => repo.porVencer(activas, f, z, this.diasAntesDeVencer, pagina),
      rezagados: () => repo.rezagados(activas, f, z, pagina),
      'menor-finalizacion': () => repo.menorFinalizacion(activas, f, z, pagina),
      abandono: () => repo.abandono(activas, f, z, pagina),
      reprobacion: () => repo.reprobacion(todas, f, z, this.periodo(f), pagina),
      consultados: () => repo.consultados(todas, f, pagina),
      'mayor-avance': () => repo.mayorAvance(activas, f, z, pagina),
    };
    return consultas[tipo]();
  }

  //areas y puestos con alguien activo en las sucursales elegidas. Los cursos siguen al area y al puesto elegidos;
  //el curso elegido no se filtra a si mismo
  async opciones(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<OpcionesDashboardDto> {
    this.exigirSucursalEnAlcance(f, actor);
    const { empresaId, marcaId, sucursalId, areaId, puestoId } = f;
    const personas = await this.personas({ empresaId, marcaId, sucursalId }, actor);
    const elegidas = personas.filter(
      (p) => (areaId === undefined || p.idDepartamento === areaId) && (puestoId === undefined || p.idPuesto === puestoId),
    );
    return { ...areasYPuestos(personas.filter((p) => p.activo)), cursos: await this.dashboardRepository.cursosConDatos(elegidas) };
  }

  //tambien las dadas de baja
  personas({ empresaId, marcaId, sucursalId, areaId, puestoId }: DashboardFiltrosDto, actor: UsuarioSesion): Promise<PersonaSab[]> {
    return this.sab.personasDe({ empresaId, marcaId, sucursalId, areaId, puestoId }, actor.alcance);
  }

  //sin fechas, el mes en curso; con una sola, se rechaza para no adivinar la otra
  periodo(f: DashboardFiltrosDto): Periodo {
    if (!f.desde && !f.hasta) return mesEnCurso(hoyEn(this.zonaHoraria));
    if (!f.desde || !f.hasta) {
      throw new UnprocessableEntityException({ message: 'Indica la fecha inicial y la final.', code: 'PERIODO_INCOMPLETO' });
    }
    const periodo = { desde: f.desde, hasta: f.hasta };
    if (periodo.desde > periodo.hasta) {
      throw new UnprocessableEntityException({ message: 'La fecha inicial debe ser anterior a la final.', code: 'PERIODO_INVALIDO' });
    }
    if (diasEntre(periodo) > MAXIMO_DIAS) {
      throw new UnprocessableEntityException({ message: 'El periodo no puede ser mayor de cinco años.', code: 'PERIODO_DEMASIADO_LARGO' });
    }
    return periodo;
  }

  //404 y no 403, para no revelar que la sucursal existe
  exigirSucursalEnAlcance(f: DashboardFiltrosDto, actor: UsuarioSesion): void {
    if (f.sucursalId !== undefined && !alcanceIncluye(actor.alcance, f.sucursalId)) {
      throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
    }
  }
}

function areasYPuestos(personas: PersonaSab[]): Pick<OpcionesDashboardDto, 'areas' | 'puestos'> {
  const areas = new Map<number, string>();
  const puestos = new Map<number, { nombre: string; areaIds: Set<number> }>();
  for (const p of personas) {
    if (p.idDepartamento !== null) areas.set(p.idDepartamento, p.departamento!);
    if (p.idPuesto === null) continue;
    const puesto = puestos.get(p.idPuesto) ?? { nombre: p.puesto!, areaIds: new Set() };
    if (p.idDepartamento !== null) puesto.areaIds.add(p.idDepartamento);
    puestos.set(p.idPuesto, puesto);
  }
  const porNombre = (a: { nombre: string }, b: { nombre: string }) => a.nombre.localeCompare(b.nombre, 'es');
  return {
    areas: [...areas].map(([id, nombre]) => ({ id, nombre })).sort(porNombre),
    puestos: [...puestos].map(([id, { nombre, areaIds }]) => ({ id, nombre, areaIds: [...areaIds] })).sort(porNombre),
  };
}
