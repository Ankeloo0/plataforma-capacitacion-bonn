import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CATALOGO_PERMISOS, PERMISOS_INSTRUCTOR, PLANTILLAS_PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import { ReemplazarPermisosDto, type CatalogoPermisosDto, type PermisosPersonaDto } from './dto/permisos.dto.js';
import { PermisosService } from './permisos.service.js';

//a las personas se les nombra con su id de SAB: pueden no tener fila en usuarios todavia
@ApiTags('Permisos')
@Roles(ROLES.SUPERUSUARIO)
@Controller()
export class PermisosController {
  constructor(private readonly permisosService: PermisosService) {}

  @ApiOperation({ summary: 'Catálogo de permisos y plantillas', description: 'Cada permiso con su grupo, qué permite y dónde aplica.' })
  @Get('permisos/catalogo')
  catalogo(): CatalogoPermisosDto {
    return { permisos: CATALOGO_PERMISOS, plantillas: PLANTILLAS_PERMISOS, permisosInstructor: PERMISOS_INSTRUCTOR };
  }

  @ApiOperation({
    summary: 'Permisos de una persona',
    description: '`sabUsuarioId` es su ID en SAB. El rol y las sucursales se leen de SAB y aquí solo se consultan.',
  })
  @Get('empleados/:sabUsuarioId/permisos')
  obtener(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number): Promise<PermisosPersonaDto> {
    return this.permisosService.obtener(sabUsuarioId);
  }

  @ApiOperation({
    summary: 'Marcar los permisos de una persona',
    description: 'Reemplaza la lista completa. Exige que tenga en SAB el rol de administrador o instructor; el instructor solo admite los suyos.',
  })
  @Put('empleados/:sabUsuarioId/permisos')
  reemplazar(
    @Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number,
    @Body() dto: ReemplazarPermisosDto,
    @UsuarioActual('id') actorId: string,
  ): Promise<PermisosPersonaDto> {
    return this.permisosService.reemplazar(sabUsuarioId, dto.permisos, actorId);
  }
}
