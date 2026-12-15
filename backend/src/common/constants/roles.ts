//roles fijos de la plataforma, coinciden con las claves de la tabla roles
export const ROLES = {
  SUPERUSUARIO: 'SUPERUSUARIO',
  ADMIN: 'ADMIN',
  INSTRUCTOR: 'INSTRUCTOR',
  EMPLEADO: 'EMPLEADO',
} as const;

export type Rol = (typeof ROLES)[keyof typeof ROLES];

export const TODOS_LOS_ROLES: Rol[] = [ROLES.SUPERUSUARIO, ROLES.ADMIN, ROLES.INSTRUCTOR, ROLES.EMPLEADO];

export type RolConPermisos = typeof ROLES.ADMIN | typeof ROLES.INSTRUCTOR;

//los que operan con los permisos y las sucursales que les marca el superusuario
export const ROLES_CON_PERMISOS: RolConPermisos[] = [ROLES.ADMIN, ROLES.INSTRUCTOR];

export function usaPermisos(rol: Rol): rol is RolConPermisos {
  return rol === ROLES.ADMIN || rol === ROLES.INSTRUCTOR;
}
