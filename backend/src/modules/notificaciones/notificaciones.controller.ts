import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ROLES, ROLES_CON_PERMISOS } from '../../common/constants/roles.js';
import { PermisoNoRequerido } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import type { NoLeidasResponseDto, NotificacionResponseDto } from './dto/notificacion.dto.js';
import { NotificacionesService } from './notificaciones.service.js';

//cada quien ve solo sus avisos; el superusuario no recibe ninguno
@ApiTags('Avisos')
@Roles(...ROLES_CON_PERMISOS, ROLES.EMPLEADO)
@PermisoNoRequerido()
@Controller('notificaciones')
export class NotificacionesController {
  constructor(private readonly notificacionesService: NotificacionesService) {}

  @ApiOperation({ summary: 'Mis avisos', description: 'Los no leídos primero y después los más recientes.' })
  @Get()
  listar(@Query() query: PaginationQueryDto, @UsuarioActual() actor: UsuarioSesion): Promise<PaginatedResponseDto<NotificacionResponseDto>> {
    return this.notificacionesService.listar(query, actor);
  }

  @ApiOperation({ summary: 'Cuántos avisos sin leer tengo' })
  @Get('no-leidas/total')
  async noLeidas(@UsuarioActual() actor: UsuarioSesion): Promise<NoLeidasResponseDto> {
    return { total: await this.notificacionesService.noLeidas(actor) };
  }

  @ApiOperation({ summary: 'Marcar todos mis avisos como leídos' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('leer-todas')
  leerTodas(@UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.notificacionesService.leerTodas(actor);
  }

  @ApiOperation({ summary: 'Marcar un aviso como leído', description: 'Si el aviso no es del usuario, 404.' })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':id/leer')
  leer(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.notificacionesService.leer(id, actor);
  }
}
