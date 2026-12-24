import { Injectable, Logger, UnprocessableEntityException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PERMISOS_INSTRUCTOR, type Permiso } from '../../common/constants/permisos.js';
import { ROLES, usaPermisos } from '../../common/constants/roles.js';
import { SabRepository } from '../sab/sab.repository.js';
import { AlcanceService } from './alcance.service.js';
import type { PermisosPersonaDto } from './dto/permisos.dto.js';
import { PermisosRepository } from './permisos.repository.js';
import { UsuariosService } from './usuarios.service.js';

//el rol y las sucursales se asignan en SAB; aqui solo se marcan los permisos de cada persona
@Injectable()
export class PermisosService {
  private readonly logger = new Logger(PermisosService.name);

  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly permisosRepository: PermisosRepository,
    private readonly sab: SabRepository,
  ) {}

  async obtener(sabUsuarioId: number): Promise<PermisosPersonaDto> {
    const { usuario, persona } = await this.usuariosService.asegurarCuenta(sabUsuarioId);
    const { rol, permisos, alcance } = await this.alcanceService.cargar(usuario, persona);
    return { rol, permisos, sucursales: await this.sab.buscarSucursales(alcance.sucursalIds) };
  }

  //tiene efecto en la siguiente peticion de la persona, sin cerrar su sesion
  async reemplazar(sabUsuarioId: number, permisos: Permiso[], actorId: string): Promise<PermisosPersonaDto> {
    const { usuario, persona } = await this.usuariosService.asegurarCuenta(sabUsuarioId);
    const { rol } = await this.alcanceService.cargar(usuario, persona);
    if (!usaPermisos(rol)) {
      throw new UnprocessableEntityException({
        message: 'Solo se marcan permisos a quien tiene en SAB el rol de administrador o de instructor.',
        code: 'SIN_ROL_CON_PERMISOS',
      });
    }
    if (rol === ROLES.INSTRUCTOR && permisos.some((p) => !PERMISOS_INSTRUCTOR.includes(p))) {
      throw new UnprocessableEntityException({
        message: 'Un instructor no puede tener uno de los permisos elegidos.',
        code: 'PERMISO_NO_DISPONIBLE',
      });
    }
    await this.permisosRepository.reemplazar(usuario.id, [...new Set(permisos)], actorId);
    return this.obtener(sabUsuarioId);
  }

  //al perder el rol dejan de servir de inmediato; se borran para que no revivan si SAB se lo devuelve.
  //sin nadie con rol no se toca nada: es mas probable que falle la lectura
  @Cron('30 3 * * *', { name: 'retirar-permisos-sin-rol' })
  async retirarSinRol(): Promise<void> {
    const personas = await this.sab.listarRoles();
    if (personas.length === 0) {
      this.logger.warn('SAB no devolvió a nadie con rol: los permisos se quedan como están');
      return;
    }
    const administradores = personas.filter((p) => p.rol === ROLES.ADMIN).map((p) => p.idUsuario);
    const borrados =
      (await this.permisosRepository.quitarSalvoA(personas.map((p) => p.idUsuario))) +
      //quien paso de administrador a instructor conserva solo los de instructor
      (await this.permisosRepository.quitarSalvoA(administradores, PERMISOS_INSTRUCTOR));
    if (borrados) this.logger.log(`Permisos retirados por perder el rol: ${borrados}`);
  }
}
