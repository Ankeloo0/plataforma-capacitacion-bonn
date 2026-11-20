import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { alcanceIncluye } from '../usuarios/alcance.service.js';
import { DashboardRepository } from './dashboard.repository.js';
import { DesgloseRepository } from './desglose.repository.js';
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
import { ListasRepository } from './listas.repository.js';
import { diasEntre, hoyEn, mesEnCurso, periodoAnterior } from './periodo.js';

//cinco anos: suficiente para comparar y evita consultas sin limite
const MAXIMO_DIAS = 5 * 366;
const CURSOS_MAS_LENTOS = 8;

@Injectable()
export class DashboardService {
  private readonly zonaHoraria: string;
  private readonly diasAntesDeVencer: number;

  constructor(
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
    const { alcance } = actor;
    const [estado, contexto, certificados, intentos, dias] = await Promise.all([
      this.dashboardRepository.estadoAsignaciones(f, alcance, this.zonaHoraria),
      this.dashboardRepository.contexto(f, alcance),
      this.dashboardRepository.certificados(f, alcance, this.zonaHoraria, [periodo, anterior]),
      this.dashboardRepository.primerIntento(f, alcance, this.zonaHoraria, [periodo, anterior]),
      this.dashboardRepository.diasParaCompletar(f, alcance, this.zonaHoraria, periodo),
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
    const filas = await this.desgloseRepository.porNivel(nivel, f, actor.alcance, this.zonaHoraria, this.periodo(f));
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
    return this.dashboardRepository.porMes(f, actor.alcance, this.zonaHoraria, this.periodo(f).hasta);
  }

  async cursosMasLentos(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<CursoTiempoDto[]> {
    this.exigirSucursalEnAlcance(f, actor);
    const filas = await this.dashboardRepository.cursosMasLentos(f, actor.alcance, this.zonaHoraria, this.periodo(f), CURSOS_MAS_LENTOS);
    return filas.map((c) => ({ ...c, diasPromedio: Math.round(c.diasPromedio * 10) / 10 }));
  }

  //las listas para actuar: cada una con sus filtros; solo la de reprobacion usa el periodo
  lista(tipo: TipoLista, f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<unknown[]> {
    this.exigirSucursalEnAlcance(f, actor);
    const { alcance } = actor;
    const repo = this.listasRepository;
    const z = this.zonaHoraria;
    const consultas: Record<TipoLista, () => Promise<unknown[]>> = {
      'por-vencer': () => repo.porVencer(f, alcance, z, this.diasAntesDeVencer),
      rezagados: () => repo.rezagados(f, alcance, z),
      'menor-finalizacion': () => repo.menorFinalizacion(f, alcance, z),
      abandono: () => repo.abandono(f, alcance, z),
      reprobacion: () => repo.reprobacion(f, alcance, z, this.periodo(f)),
      consultados: () => repo.consultados(f, alcance),
      'mayor-avance': () => repo.mayorAvance(f, alcance, z),
    };
    return consultas[tipo]();
  }

  opciones(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<OpcionesDashboardDto> {
    this.exigirSucursalEnAlcance(f, actor);
    return this.dashboardRepository.opciones(f, actor.alcance);
  }

  //sin fechas, el mes en curso; con una sola, se rechaza para no adivinar la otra
  private periodo(f: DashboardFiltrosDto): Periodo {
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
  private exigirSucursalEnAlcance(f: DashboardFiltrosDto, actor: UsuarioSesion): void {
    if (f.sucursalId && !alcanceIncluye(actor.alcance, f.sucursalId)) {
      throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
    }
  }
}
