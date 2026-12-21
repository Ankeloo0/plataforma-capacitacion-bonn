import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { BuscarEmpleadoDto, type EmpleadoEncontradoDto, ReporteParamDto, ReporteQueryDto } from './dto/reporte.dto.js';
import { ReportesService } from './reportes.service.js';

@ApiTags('Reportes')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@RequierePermiso(PERMISOS.REPORTES_VER)
@Controller('reportes')
export class ReportesController {
  constructor(private readonly reportesService: ReportesService) {}

  //va antes de :tipo para que no la tome como un reporte
  @ApiOperation({
    summary: 'Buscar al empleado del historial',
    description: 'Por nombre o número, hasta 20, de las sucursales del administrador. Incluye a los dados de baja.',
  })
  @Get('empleados')
  buscarEmpleados(@Query() query: BuscarEmpleadoDto, @UsuarioActual() actor: UsuarioSesion): Promise<EmpleadoEncontradoDto[]> {
    return this.reportesService.buscarEmpleados(query, actor);
  }

  @ApiOperation({
    summary: 'Descargar un reporte',
    description:
      'Se genera al pedirlo y no se guarda. Usa los filtros del dashboard; el administrador solo obtiene datos de sus sucursales. ' +
      'historial-empleado pide sabUsuarioId (422 EMPLEADO_REQUERIDO; fuera del alcance, 404). comparativo, solo el superusuario (403), ' +
      'por empresa, marca o sucursal con nivel. incluirBajas aplica a evaluaciones y certificados. ' +
      'Más de 2,000 filas en PDF o de 20,000 en Excel responde 422 REPORTE_DEMASIADO_GRANDE.',
  })
  @ApiProduces('application/pdf', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Get(':tipo')
  async descargar(
    @Param() { tipo }: ReporteParamDto,
    @Query() filtros: ReporteQueryDto,
    @UsuarioActual() actor: UsuarioSesion,
    @Res() res: Response,
  ): Promise<void> {
    const { nombreArchivo, contenido, tipoContenido } = await this.reportesService.generar(tipo, filtros, actor);
    res.setHeader('Content-Type', tipoContenido);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Disposition', `attachment; filename="${nombreArchivo}"`);
    res.send(contenido);
  }
}
