import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS, type Permiso } from '../../common/constants/permisos.js';
import { ROLES, usaPermisos, type Rol } from '../../common/constants/roles.js';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { AlcanceRepository, type SucursalDeAlcance } from './alcance.repository.js';

const SIN_ALCANCE: Alcance = { sinLimite: false, sucursalIds: [] };

@Injectable()
export class AlcanceService {
  constructor(private readonly alcanceRepository: AlcanceRepository) {}

  //se llama en cada peticion: quitar un permiso o una sucursal tiene efecto inmediato
  async cargar(usuario: { id: string; rol: Rol }): Promise<{ permisos: Permiso[]; alcance: Alcance }> {
    if (usuario.rol === ROLES.SUPERUSUARIO) {
      return { permisos: TODOS_LOS_PERMISOS, alcance: { sinLimite: true, sucursalIds: [] } };
    }
    if (!usaPermisos(usuario.rol)) return { permisos: [], alcance: SIN_ALCANCE };

    const [permisos, sucursalIds] = await Promise.all([
      this.alcanceRepository.permisosDe(usuario.id),
      this.alcanceRepository.sucursalesOperablesDe(usuario.id),
    ]);
    //aunque la base tuviera otro permiso, el instructor no pasa de los suyos
    const propios = usuario.rol === ROLES.INSTRUCTOR ? permisos.filter((p) => PERMISOS_INSTRUCTOR.includes(p)) : permisos;
    return { permisos: propios, alcance: { sinLimite: false, sucursalIds } };
  }

  permisosDe(usuarioId: string): Promise<Permiso[]> {
    return this.alcanceRepository.permisosDe(usuarioId);
  }

  sucursalesDe(usuarioId: string): Promise<SucursalDeAlcance[]> {
    return this.alcanceRepository.sucursalesDe(usuarioId);
  }

  async reemplazarAcceso(usuarioId: string, permisos: Permiso[], sucursalIds: string[], actorId: string): Promise<void> {
    const unicas = [...new Set(sucursalIds)];
    const existentes = await this.alcanceRepository.idsDeSucursalesExistentes(unicas);
    if (existentes.length !== unicas.length) {
      throw new UnprocessableEntityException({
        message: 'Una de las sucursales elegidas no existe.',
        code: 'SUCURSAL_NO_ENCONTRADA',
      });
    }
    await this.alcanceRepository.reemplazarAcceso(usuarioId, [...new Set(permisos)], unicas, actorId);
  }

  //sucursal de un empleado nuevo o trasladado. Fuera del alcance responde 404,
  //como si no existiera. Una sucursal o empresa inactiva solo puede llegar del superusuario: el alcance
  //del administrador ya no la incluye.
  async exigirSucursal(alcance: Alcance, sucursalId: string): Promise<{ id: string; empresaId: string }> {
    const sucursal = alcanceIncluye(alcance, sucursalId) ? await this.alcanceRepository.sucursalParaEmpleado(sucursalId) : null;
    if (!sucursal) throw new NotFoundException({ message: 'La sucursal no existe.', code: 'SUCURSAL_NO_ENCONTRADA' });
    if (!sucursal.operable) {
      throw new UnprocessableEntityException({
        message: 'La sucursal o su empresa están desactivadas. Elige otra.',
        code: 'SUCURSAL_INACTIVA',
      });
    }
    return { id: sucursal.id, empresaId: sucursal.empresaId };
  }
}

//para los repositorios: true si la sucursal esta en el alcance
export function alcanceIncluye(alcance: Alcance, sucursalId: string | null): boolean {
  return alcance.sinLimite || (sucursalId !== null && alcance.sucursalIds.includes(sucursalId));
}
