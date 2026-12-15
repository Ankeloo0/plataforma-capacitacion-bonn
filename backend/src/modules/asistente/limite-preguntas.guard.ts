import { type ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';

export const PREGUNTAS_POR_MINUTO = 6;

//cuenta por usuario y no por ip, porque una sucursal sale con la misma
@Injectable()
export class LimitePreguntasGuard extends ThrottlerGuard {
  protected override getTracker(req: { user: UsuarioSesion }): Promise<string> {
    return Promise.resolve(req.user.id);
  }

  //una conversacion nueva y una que sigue comparten el mismo limite
  protected override generateKey(_contexto: ExecutionContext, usuarioId: string): string {
    return `asistente-${usuarioId}`;
  }

  protected override getErrorMessage(): Promise<string> {
    return Promise.resolve('Hiciste varias preguntas seguidas. Espera un minuto e intenta de nuevo.');
  }
}
