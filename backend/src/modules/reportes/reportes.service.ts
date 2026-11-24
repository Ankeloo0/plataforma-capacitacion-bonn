import { ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLES } from '../../common/constants/roles.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { DashboardService } from '../dashboard/dashboard.service.js';
import type { DashboardFiltrosDto, Periodo } from '../dashboard/dto/dashboard.dto.js';
import type { NivelDesglose } from '../dashboard/dto/desglose.dto.js';
import type { ListasEjecutivo } from './reporte-secciones.js';
import {
  indicadores,
  NOMBRE_NIVEL,
  seccionesCertificados,
  seccionesEvaluaciones,
  seccionesHistorial,
  tablaAvanceEmpleados,
  tablaCursos,
  tablaDesglose,
  tablaMeses,
  tablaPendientes,
  tablasListas,
} from './reporte-secciones.js';
import { hoyEn } from '../dashboard/periodo.js';
import type {
  BuscarEmpleadoDto,
  EmpleadoEncontradoDto,
  EncabezadoReporte,
  FormatoReporte,
  NivelComparativo,
  Reporte,
  ReporteQueryDto,
  SeccionReporte,
  TipoReporte,
} from './dto/reporte.dto.js';
import { ReporteExcelService } from './reporte-excel.service.js';
import { ReportePdfService } from './reporte-pdf.service.js';
import { type DatosEmpleado, type NombresDeFiltros, ReportesRepository, type SucursalIncluida } from './reportes.repository.js';

//un pdf mas largo pesa y nadie lo lee: para eso esta el excel.
//el excel tambien tiene tope, para no armar en memoria un libro sin fin
export const LIMITE_FILAS: Record<FormatoReporte, number> = { pdf: 2000, xlsx: 20_000 };

const TIPO_CONTENIDO: Record<FormatoReporte, string> = {
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const EMPLEADOS_ENCONTRADOS = 20;

const TITULOS: Record<TipoReporte, string> = {
  ejecutivo: 'Dashboard ejecutivo',
  'avance-empleados': 'Avance por empleado',
  'avance-areas': 'Avance por área',
  evaluaciones: 'Resultados de evaluaciones',
  'cursos-completados': 'Cursos completados',
  pendientes: 'Cursos pendientes y vencidos',
  certificados: 'Certificados emitidos',
  'historial-empleado': 'Historial del empleado',
  comparativo: 'Comparativo',
};

type Filtro = 'periodo' | 'area' | 'puesto' | 'curso' | 'bajas';

//los filtros que usa cada reporte; solo esos salen en el encabezado
const FILTROS: Record<TipoReporte, Filtro[]> = {
  ejecutivo: ['periodo', 'area', 'puesto', 'curso'],
  'avance-empleados': ['area', 'puesto', 'curso'],
  'avance-areas': ['periodo', 'curso'],
  evaluaciones: ['periodo', 'area', 'puesto', 'curso', 'bajas'],
  'cursos-completados': ['periodo', 'area', 'puesto', 'curso'],
  pendientes: ['area', 'puesto', 'curso'],
  certificados: ['periodo', 'area', 'puesto', 'curso', 'bajas'],
  'historial-empleado': [],
  comparativo: ['periodo', 'curso'],
};

const ENTRE: Record<NivelComparativo, string> = { empresa: 'empresas', marca: 'marcas', sucursal: 'sucursales' };

const fecha = (texto: string) => texto.split('-').reverse().join('/');

interface Contenido {
  titulo?: string;
  secciones: SeccionReporte[];
  empleado?: DatosEmpleado;
}

interface Contexto {
  f: ReporteQueryDto;
  actor: UsuarioSesion;
  periodo: Periodo;
}

//arma los datos de cada reporte y los entrega al pdf o al excel. se genera al pedirlo y no se guarda
@Injectable()
export class ReportesService {
  private readonly zonaHoraria: string;
  private readonly diasAntesDeVencer: number;

  constructor(
    private readonly reportesRepository: ReportesRepository,
    private readonly dashboardService: DashboardService,
    private readonly reportePdfService: ReportePdfService,
    private readonly reporteExcelService: ReporteExcelService,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    this.diasAntesDeVencer = config.get<number>('notificaciones.diasAntesDeVencer', 7);
  }

  buscarEmpleados({ buscar, ...sucursales }: BuscarEmpleadoDto, actor: UsuarioSesion): Promise<EmpleadoEncontradoDto[]> {
    this.dashboardService.exigirSucursalEnAlcance(sucursales, actor);
    return this.reportesRepository.buscarEmpleados(buscar, sucursales, actor.alcance, EMPLEADOS_ENCONTRADOS);
  }

  async generar(
    tipo: TipoReporte,
    f: ReporteQueryDto,
    actor: UsuarioSesion,
  ): Promise<{ nombreArchivo: string; contenido: Buffer; tipoContenido: string }> {
    const reporte = await this.datos(tipo, f, actor);
    const contenido = f.formato === 'xlsx' ? await this.reporteExcelService.generar(reporte) : await this.reportePdfService.generar(reporte);
    return { nombreArchivo: `${reporte.nombreArchivo}.${f.formato}`, contenido, tipoContenido: TIPO_CONTENIDO[f.formato] };
  }

  async datos(tipo: TipoReporte, f: ReporteQueryDto, actor: UsuarioSesion): Promise<Reporte> {
    if (tipo === 'comparativo' && actor.rol !== ROLES.SUPERUSUARIO) {
      throw new ForbiddenException({ message: 'Solo el superusuario genera el comparativo.', code: 'REPORTE_NO_PERMITIDO' });
    }
    this.dashboardService.exigirSucursalEnAlcance(f, actor);
    const ctx: Contexto = { f, actor, periodo: this.dashboardService.periodo(f) };
    const contenido = await this.contenido(tipo, ctx);
    const hoy = hoyEn(this.zonaHoraria);
    return {
      titulo: contenido.titulo ?? TITULOS[tipo],
      nombreArchivo: `reporte-${tipo}-${hoy}`,
      encabezado: await this.encabezado(tipo, ctx, contenido.empleado),
      secciones: contenido.secciones,
    };
  }

  private contenido(tipo: TipoReporte, ctx: Contexto): Promise<Contenido> {
    const { f, actor, periodo } = ctx;
    const repo = this.reportesRepository;
    const z = this.zonaHoraria;
    const alcance = actor.alcance;
    //una fila de mas para saber si se pasa del limite
    const limite = LIMITE_FILAS[f.formato] + 1;
    const bajas = f.incluirBajas ?? false;
    switch (tipo) {
      case 'ejecutivo':
        return this.ejecutivo(f, actor);
      case 'avance-empleados':
        return repo.avanceEmpleados(f, alcance, z, limite).then((filas) => ({ secciones: [tablaAvanceEmpleados(this.dentroDelLimite(filas, f.formato))] }));
      case 'avance-areas':
        return this.dashboardService.desglose('area', f, actor).then((filas) => ({ secciones: [tablaDesglose('area', filas)] }));
      case 'evaluaciones':
        return repo
          .resultadosEvaluaciones(f, alcance, z, periodo, bajas, limite)
          .then((filas) => ({ secciones: seccionesEvaluaciones(this.dentroDelLimite(filas, f.formato)) }));
      case 'cursos-completados':
        return repo.cursosCompletados(f, alcance, z, periodo).then((filas) => ({ secciones: [tablaCursos(filas)] }));
      case 'pendientes':
        return repo.pendientes(f, alcance, z, limite).then((filas) => ({ secciones: [tablaPendientes(this.dentroDelLimite(filas, f.formato))] }));
      case 'certificados':
        return repo
          .certificados(f, alcance, z, periodo, bajas, limite)
          .then((filas) => ({ secciones: seccionesCertificados(this.dentroDelLimite(filas, f.formato)) }));
      case 'historial-empleado':
        return this.historial(f, actor);
      case 'comparativo': {
        const nivel = f.nivel ?? 'empresa';
        return this.dashboardService
          .desglose(nivel, f, actor)
          .then((filas) => ({ titulo: `Comparativo entre ${ENTRE[nivel]}`, secciones: [tablaDesglose(nivel, filas)] }));
      }
    }
  }

  private async ejecutivo(f: DashboardFiltrosDto, actor: UsuarioSesion): Promise<Contenido> {
    const ds = this.dashboardService;
    const nivel = nivelDelEjecutivo(f, actor);
    const [resumen, meses, desglose, porVencer, rezagados, menorFinalizacion, abandono, reprobacion, consultados, mayorAvance] = await Promise.all([
      ds.resumen(f, actor),
      ds.tendencias(f, actor),
      nivel ? ds.desglose(nivel, f, actor) : Promise.resolve([]),
      ds.lista('por-vencer', f, actor),
      ds.lista('rezagados', f, actor),
      ds.lista('menor-finalizacion', f, actor),
      ds.lista('abandono', f, actor),
      ds.lista('reprobacion', f, actor),
      ds.lista('consultados', f, actor),
      ds.lista('mayor-avance', f, actor),
    ]);
    const listas = { porVencer, rezagados, menorFinalizacion, abandono, reprobacion, consultados, mayorAvance } as ListasEjecutivo;
    return {
      secciones: [
        indicadores(resumen),
        ...(nivel ? [tablaDesglose(nivel, desglose, `Por ${NOMBRE_NIVEL[nivel].toLowerCase()}`)] : []),
        tablaMeses(meses),
        ...tablasListas(listas, this.diasAntesDeVencer),
      ],
    };
  }

  //el empleado puede estar dado de baja; fuera del alcance, 404 para no revelar que existe
  private async historial(f: ReporteQueryDto, actor: UsuarioSesion): Promise<Contenido> {
    if (!f.empleadoId) {
      throw new UnprocessableEntityException({ message: 'Elige un empleado.', code: 'EMPLEADO_REQUERIDO' });
    }
    const empleado = await this.reportesRepository.empleado(f.empleadoId, actor.alcance);
    if (!empleado) throw new NotFoundException({ message: 'El empleado no existe.', code: 'EMPLEADO_NO_ENCONTRADO' });
    const [cursos, intentos, certificados] = await Promise.all([
      this.reportesRepository.cursosDelEmpleado(empleado.id, this.zonaHoraria),
      this.reportesRepository.intentosDelEmpleado(empleado.id, this.zonaHoraria),
      this.reportesRepository.certificadosDelEmpleado(empleado.id, this.zonaHoraria),
    ]);
    return { titulo: `Historial de ${empleado.nombre}`, secciones: seccionesHistorial(empleado, cursos, intentos, certificados), empleado };
  }

  private dentroDelLimite<T>(filas: T[], formato: FormatoReporte): T[] {
    const limite = LIMITE_FILAS[formato];
    if (filas.length > limite) {
      const sugerencia = formato === 'pdf' ? 'Descárgalo en Excel o reduce' : 'Reduce';
      throw new UnprocessableEntityException({
        message: `El reporte tiene más de ${limite.toLocaleString('es-MX')} filas. ${sugerencia} los filtros o el periodo.`,
        code: 'REPORTE_DEMASIADO_GRANDE',
      });
    }
    return filas;
  }

  private async encabezado(tipo: TipoReporte, ctx: Contexto, empleado?: DatosEmpleado): Promise<EncabezadoReporte> {
    const { f, actor, periodo } = ctx;
    const [nombres, sucursales] = await Promise.all([
      this.reportesRepository.nombres(actor.id, f),
      empleado
        ? Promise.resolve<SucursalIncluida[]>([{ empresa: empleado.empresa, marca: empleado.marca, sucursal: empleado.sucursal }])
        : this.reportesRepository.sucursalesIncluidas(filtroDeSucursales(tipo, f), actor.alcance),
    ]);
    const variasEmpresas = new Set(sucursales.map((s) => s.empresa)).size > 1;
    return {
      generadoEn: new Date(),
      generadoPor: nombres.generadoPor,
      filtros: filtrosDelEncabezado(FILTROS[tipo], f, periodo, nombres),
      empresas: [...new Set(sucursales.map((s) => s.empresa))],
      marcas: [...new Set(sucursales.flatMap((s) => (s.marca ? [s.marca] : [])))].sort((a, b) => a.localeCompare(b, 'es')),
      //con varias empresas, dos sucursales pueden llamarse igual
      sucursales: sucursales.map((s) => (variasEmpresas ? `${s.sucursal} (${s.empresa})` : s.sucursal)),
    };
  }
}

//solo los filtros que usa el reporte, y de esos los que se eligieron
function filtrosDelEncabezado(usa: Filtro[], f: ReporteQueryDto, periodo: Periodo, nombres: NombresDeFiltros): [string, string][] {
  const filtros: [string, string][] = [];
  if (usa.includes('periodo')) filtros.push(['Periodo', `${fecha(periodo.desde)} al ${fecha(periodo.hasta)}`]);
  if (usa.includes('area') && nombres.area) filtros.push(['Área', nombres.area]);
  if (usa.includes('puesto') && nombres.puesto) filtros.push(['Puesto', nombres.puesto]);
  if (usa.includes('curso') && nombres.curso) filtros.push(['Curso', nombres.curso]);
  if (usa.includes('bajas')) filtros.push(['Empleados dados de baja', f.incluirBajas ? 'Incluidos' : 'No incluidos']);
  return filtros;
}

//como en el dashboard: el siguiente nivel de lo elegido; un puesto ya no se desglosa
export function nivelDelEjecutivo(f: DashboardFiltrosDto, actor: UsuarioSesion): NivelDesglose | null {
  if (f.puestoId) return null;
  if (f.areaId) return 'puesto';
  if (f.sucursalId) return 'area';
  if (f.empresaId || f.marcaId) return 'sucursal';
  return actor.rol === ROLES.SUPERUSUARIO ? 'empresa' : 'sucursal';
}

//el comparativo no se filtra por su propio nivel ni por los mas finos (como el desglose); lo demas, con todo lo elegido
function filtroDeSucursales(tipo: TipoReporte, f: ReporteQueryDto): DashboardFiltrosDto {
  if (tipo !== 'comparativo') return f;
  const nivel = f.nivel ?? 'empresa';
  if (nivel === 'empresa') return { marcaId: f.marcaId };
  if (nivel === 'marca') return { empresaId: f.empresaId };
  return { empresaId: f.empresaId, marcaId: f.marcaId };
}
