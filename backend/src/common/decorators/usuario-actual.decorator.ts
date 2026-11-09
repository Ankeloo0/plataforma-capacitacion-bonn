import { createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { ERROR_SESION_REQUERIDA } from '../constants/errores.js';
import type { UsuarioSesion } from '../interfaces/usuario-sesion.interface.js';

//datos de la sesion (request.user). El autor y el alcance salen de aqui, nunca del cliente
export const UsuarioActual = createParamDecorator(
  (campo: keyof UsuarioSesion | undefined, ctx: ExecutionContext) => {
    const usuario = obtenerUsuarioSesion(ctx);
    return campo ? usuario[campo] : usuario;
  },
);

function obtenerUsuarioSesion(ctx: ExecutionContext): UsuarioSesion {
  const request = ctx.switchToHttp().getRequest<Request & { user?: UsuarioSesion }>();
  if (!request.user) {
    //solo pasa si el decorador se usa en una ruta @Public(): es un error de programacion.
    throw new UnauthorizedException(ERROR_SESION_REQUERIDA);
  }
  return request.user;
}
