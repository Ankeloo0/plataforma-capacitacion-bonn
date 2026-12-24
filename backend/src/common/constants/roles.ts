//administrador e instructor se asignan en SAB, y el superusuario tambien (tb_user.superusuario); los demas son empleados
export const ROLES = {
  SUPERUSUARIO: 'SUPERUSUARIO',
  ADMIN: 'ADMIN',
  INSTRUCTOR: 'INSTRUCTOR',
  EMPLEADO: 'EMPLEADO',
} as const;

export type Rol = (typeof ROLES)[keyof typeof ROLES];

export const TODOS_LOS_ROLES: Rol[] = [ROLES.SUPERUSUARIO, ROLES.ADMIN, ROLES.INSTRUCTOR, ROLES.EMPLEADO];

export type RolConPermisos = typeof ROLES.ADMIN | typeof ROLES.INSTRUCTOR;

//operan con los permisos que les marca el superusuario y las sucursales que tienen en SAB
export const ROLES_CON_PERMISOS: RolConPermisos[] = [ROLES.ADMIN, ROLES.INSTRUCTOR];

export function usaPermisos(rol: Rol): rol is RolConPermisos {
  return rol === ROLES.ADMIN || rol === ROLES.INSTRUCTOR;
}
