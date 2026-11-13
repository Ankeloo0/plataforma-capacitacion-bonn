import { SetMetadata } from '@nestjs/common';
import type { Rol } from '../constants/roles.js';

export const ROLES_KEY = 'roles';

//roles que pueden usar una ruta. toda ruta que no sea @Public() los declara,
//RolesGuard rechaza las que no tienen @Roles para que un olvido no la deje abierta
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);
