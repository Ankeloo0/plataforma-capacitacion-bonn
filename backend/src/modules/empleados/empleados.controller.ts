import { Controller, Get, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { QueryEmpleadosDto } from './dto/empleado.dto.js';
import type { EmpleadoResponseDto } from './dto/empleado-response.dto.js';
import type { ResumenEmpleadoDto } from '../aprendizaje/dto/resumen-empleado.dto.js';
import { EmpleadosService } from './empleados.service.js';

//altas, bajas, puestos y sucursales se manejan en SAB: aqui solo se consultan
@ApiTags('Empleados')
@Roles(ROLES.SUPERUSUARIO, ...ROLES_CON_PERMISOS)
@Controller('empleados')
export class EmpleadosController {
  constructor(private readonly empleadosService: EmpleadosService) {}

  @ApiOperation({
    summary: 'Listar empleados',
    description: 'Solo los de las sucursales del alcance. Búsqueda por nombre o número, filtros de empresa, marca, sucursal, área, puesto, rol y estado.',
  })
  @RequierePermiso(PERMISOS.EMPLEADOS_VER)
  @Get()
  listar(@Query() query: QueryEmpleadosDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<EmpleadoResponseDto>> {
    return this.empleadosService.listar(query, actor);
  }

  @ApiOperation({
    summary: 'Resumen de capacitación de un empleado',
    description: 'Sus obligatorios, sus cursos por estado a hoy, y sus certificados y horas acumulados. Solo de las sucursales del alcance.',
  })
  @RequierePermiso(PERMISOS.EMPLEADOS_VER)
  @Get(':sabUsuarioId/resumen')
  resumen(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number, @UsuarioActual() actor: UsuarioSesion): Promise<ResumenEmpleadoDto> {
    return this.empleadosService.resumen(sabUsuarioId, actor);
  }

  @ApiOperation({ summary: 'Ver la ficha de un empleado', description: '`sabUsuarioId` es su ID en SAB.' })
  @RequierePermiso(PERMISOS.EMPLEADOS_VER)
  @Get(':sabUsuarioId')
  obtener(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number, @UsuarioActual() actor: UsuarioSesion): Promise<EmpleadoResponseDto> {
    return this.empleadosService.obtener(sabUsuarioId, actor);
  }
}
