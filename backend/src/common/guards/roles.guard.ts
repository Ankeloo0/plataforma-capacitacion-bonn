import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ERROR_SESION_REQUERIDA, ERROR_SIN_PERMISO } from '../constants/errores.js';
import type { Rol } from '../constants/roles.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { UsuarioSesion } from '../interfaces/usuario-sesion.interface.js';

//autorizacion por rol, global desde AppModule.
//las rutas @Public() pasan sin revisar nada, sin usuario es 401,
//una ruta sin @Roles es 403 (asi un olvido no la deja abierta) y un rol que no esta tambien 403.
//Es orden para los controllers; la empresa y el dueno del recurso se validan en cada service
@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const destinos = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, destinos)) {
      return true;
    }

    const usuario = context.switchToHttp().getRequest<Request & { user?: UsuarioSesion }>().user;
    if (!usuario) {
      throw new UnauthorizedException(ERROR_SESION_REQUERIDA);
    }

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_KEY, destinos);
    if (!roles || roles.length === 0) {
      this.logger.error(
        `La ruta ${context.getClass().name}.${context.getHandler().name} no declara @Roles ni @Public; se rechaza.`,
      );
      throw new ForbiddenException(ERROR_SIN_PERMISO);
    }

    if (!roles.includes(usuario.rol)) {
      throw new ForbiddenException(ERROR_SIN_PERMISO);
    }
    return true;
  }
}
