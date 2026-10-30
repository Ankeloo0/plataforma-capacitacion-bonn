import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { PERMITIDO_ENTRANDO_COMO_KEY } from '../../../common/decorators/permitido-entrando-como.decorator.js';
import type { UsuarioSesion } from '../../../common/interfaces/usuario-sesion.interface.js';

const LECTURA = ['GET', 'HEAD'];

//quien entra como un empleado solo ve: nada se guarda en su nombre (avance, evaluaciones, contrasena)
@Injectable()
export class SoloLecturaEntrandoComoGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request & { user?: UsuarioSesion }>();
    if (!request.user?.entradoPor || LECTURA.includes(request.method)) return true;
    if (this.reflector.getAllAndOverride<boolean>(PERMITIDO_ENTRANDO_COMO_KEY, [context.getHandler(), context.getClass()])) {
      return true;
    }
    throw new ForbiddenException({
      message: 'Estás viendo la plataforma como este empleado: no puedes hacer cambios en su nombre.',
      code: 'SOLO_LECTURA_ENTRANDO_COMO',
    });
  }
}
