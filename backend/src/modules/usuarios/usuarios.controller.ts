import { Controller, HttpCode, Param, ParseIntPipe, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PERMISOS } from '../../common/constants/permisos.js';
import { ROLES } from '../../common/constants/roles.js';
import { RequierePermiso } from '../../common/decorators/requiere-permiso.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { UsuarioActual } from '../../common/decorators/usuario-actual.decorator.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { UsuariosService } from './usuarios.service.js';

@ApiTags('Cuentas')
@Roles(ROLES.SUPERUSUARIO, ROLES.ADMIN)
@Controller('empleados')
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @ApiOperation({
    summary: 'Desbloquear una cuenta',
    description:
      'Quita el bloqueo por intentos fallidos antes de que pase el tiempo. `sabUsuarioId` es su ID en SAB. El superusuario, a cualquiera; un administrador, a empleados de sus sucursales.',
  })
  @ApiNoContentResponse({ description: 'Cuenta desbloqueada.' })
  @RequierePermiso(PERMISOS.EMPLEADOS_DESBLOQUEAR)
  @Post(':sabUsuarioId/desbloquear')
  @HttpCode(204)
  desbloquear(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.usuariosService.desbloquear(sabUsuarioId, actor);
  }

  @ApiOperation({
    summary: 'Cerrar las sesiones de una persona',
    description:
      'Invalida todas sus sesiones abiertas; tendrá que volver a iniciar sesión. Sirve cuando cambia su contraseña en SAB porque alguien más la conocía. `sabUsuarioId` es su ID en SAB. Solo el superusuario.',
  })
  @ApiNoContentResponse({ description: 'Sesiones cerradas.' })
  @Roles(ROLES.SUPERUSUARIO)
  @Post(':sabUsuarioId/cerrar-sesiones')
  @HttpCode(204)
  cerrarSesiones(@Param('sabUsuarioId', ParseIntPipe) sabUsuarioId: number, @UsuarioActual() actor: UsuarioSesion): Promise<void> {
    return this.usuariosService.cerrarSesiones(sabUsuarioId, actor);
  }
}
