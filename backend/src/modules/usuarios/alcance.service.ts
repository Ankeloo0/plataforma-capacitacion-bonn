import { Injectable } from '@nestjs/common';
import { PERMISOS_ADMIN, PERMISOS_INSTRUCTOR, TODOS_LOS_PERMISOS, type Permiso } from '../../common/constants/permisos.js';
import { ROLES, type Rol } from '../../common/constants/roles.js';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { type PersonaSab, SabRepository } from '../sab/sab.repository.js';
import type { Usuario } from './entities/usuario.entity.js';

export interface Acceso {
  rol: Rol;
  permisos: Permiso[];
  alcance: Alcance;
}

@Injectable()
export class AlcanceService {
  constructor(private readonly sab: SabRepository) {}

  //se llama en cada peticion: quitar un rol o una sucursal en SAB tiene efecto inmediato.
  //los permisos salen del rol, no se marcan por persona.
  //el superusuario de SAB manda aunque tambien tenga rol de administrador o instructor
  async cargar(usuario: Pick<Usuario, 'id' | 'sabUsuarioId'>, persona: Pick<PersonaSab, 'esSuperusuario'>): Promise<Acceso> {
    if (persona.esSuperusuario) {
      return { rol: ROLES.SUPERUSUARIO, permisos: TODOS_LOS_PERMISOS, alcance: { sinLimite: true, sucursalIds: [] } };
    }
    const { roles, idsSucursales } = await this.sab.leerAcceso(usuario.sabUsuarioId);
    if (roles.length === 0) {
      return { rol: ROLES.EMPLEADO, permisos: [], alcance: { sinLimite: false, sucursalIds: [] } };
    }

    //con los dos roles manda el de administrador
    const rol = roles.includes(ROLES.ADMIN) ? ROLES.ADMIN : ROLES.INSTRUCTOR;
    const permisos = rol === ROLES.ADMIN ? PERMISOS_ADMIN : PERMISOS_INSTRUCTOR;
    return { rol, permisos, alcance: { sinLimite: false, sucursalIds: idsSucursales } };
  }
}

//para los repositorios: true si la sucursal esta en el alcance
export function alcanceIncluye(alcance: Alcance, sucursalId: number): boolean {
  return alcance.sinLimite || alcance.sucursalIds.includes(sucursalId);
}
