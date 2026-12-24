import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { DashboardService } from './dashboard.service.js';
import {
  type CursoTiempoDto,
  DashboardFiltrosDto,
  type MesDashboardDto,
  type OpcionesDashboardDto,
  type ResumenDashboardDto,
} from './dto/dashboard.dto.js';
import { type DesgloseDto, DesgloseQueryDto } from './dto/desglose.dto.js';
import { ListaParamDto, ListaQueryDto } from './dto/listas.dto.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';

//el administrador ve solo sus sucursales; el superusuario, toda la plataforma o lo que elija
@ApiTags('Dashboard')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@RequierePermiso(PERMISOS.REPORTES_VER)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @ApiOperation({
    summary: 'Indicadores principales',
    description: 'Cumplimiento de obligatorios, vencidas, finalización, certificados, horas, aprobación al primer intento y asignaciones por estado, con su contexto. Los de estado son a hoy; certificados, horas y aprobación al primer intento, del periodo y del anterior.',
  })
  @Get('resumen')
  resumen(@Query() filtros: DashboardFiltrosDto, @UsuarioActual() actor: UsuarioSesion): Promise<ResumenDashboardDto> {
    return this.dashboardService.resumen(filtros, actor);
  }

  @ApiOperation({
    summary: 'Desglose por nivel y comparativo',
    description:
      'Cumplimiento, participación, promedio de calificación y comparativo por empresa, marca, sucursal, área o puesto: solo grupos con empleados activos en el alcance. ' +
      'El eje no se filtra por sí mismo ni por niveles más finos. Empresa y marca, solo el superusuario.',
  })
  @Get('desglose')
  desglose(@Query() { nivel, ...filtros }: DesgloseQueryDto, @UsuarioActual() actor: UsuarioSesion): Promise<DesgloseDto[]> {
    return this.dashboardService.desglose(nivel, filtros, actor);
  }

  @ApiOperation({ summary: 'Tendencia mensual', description: 'Certificados y horas de los 12 meses que terminan en el mes de la fecha final.' })
  @Get('tendencias')
  tendencias(@Query() filtros: DashboardFiltrosDto, @UsuarioActual() actor: UsuarioSesion): Promise<MesDashboardDto[]> {
    return this.dashboardService.tendencias(filtros, actor);
  }

  @ApiOperation({ summary: 'Cursos que más tardan en completarse', description: 'Tiempo promedio para completar cada curso, en el periodo.' })
  @Get('tiempos')
  tiempos(@Query() filtros: DashboardFiltrosDto, @UsuarioActual() actor: UsuarioSesion): Promise<CursoTiempoDto[]> {
    return this.dashboardService.cursosMasLentos(filtros, actor);
  }

  @ApiOperation({
    summary: 'Listas para actuar',
    description:
      'Por páginas, 5 por omisión (?page=&limit=, hasta 50): por-vencer (vencen en los próximos días del aviso), rezagados, menor-finalizacion (mínimo 5 asignaciones), ' +
      'abandono (en proceso sin actividad en 30 días), reprobacion (mínimo 5 intentos en el periodo), consultados y mayor-avance. Solo reprobación usa el periodo.',
  })
  @Get('listas/:tipo')
  async lista(@Param() { tipo }: ListaParamDto, @Query() consulta: ListaQueryDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<unknown>> {
    const { page, limit, ...filtros } = consulta;
    const { filas, total } = await this.dashboardService.lista(tipo, filtros, actor, { limit, offset: (page - 1) * limit });
    return PaginatedResponseDto.crear(filas, total, { page, limit });
  }

  @ApiOperation({ summary: 'Opciones de los filtros', description: 'Áreas y puestos con personas activas en las sucursales elegidas, y los cursos con asignaciones o certificados en el alcance.' })
  @Get('opciones')
  opciones(@Query() filtros: DashboardFiltrosDto, @UsuarioActual() actor: UsuarioSesion): Promise<OpcionesDashboardDto> {
    return this.dashboardService.opciones(filtros, actor);
  }
}
