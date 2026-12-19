import { Injectable, UnprocessableEntityException } from '@nestjs/common';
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
  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly alcanceService: AlcanceService,
    private readonly permisosRepository: PermisosRepository,
    private readonly sab: SabRepository,
  ) {}

  async obtener(sabUsuarioId: number): Promise<PermisosPersonaDto> {
    const { usuario } = await this.usuariosService.asegurarCuenta(sabUsuarioId);
    const { rol, permisos, alcance } = await this.alcanceService.cargar(usuario);
    return { rol, permisos, sucursales: await this.sab.buscarSucursales(alcance.sucursalIds) };
  }

  //tiene efecto en la siguiente peticion de la persona, sin cerrar su sesion
  async reemplazar(sabUsuarioId: number, permisos: Permiso[], actorId: string): Promise<PermisosPersonaDto> {
    const { usuario } = await this.usuariosService.asegurarCuenta(sabUsuarioId);
    const { rol } = await this.alcanceService.cargar(usuario);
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
}
