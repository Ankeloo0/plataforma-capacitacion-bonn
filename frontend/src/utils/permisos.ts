import type { Perfil, Permiso, Rol } from '../features/auth/types/auth.types';

//los que operan con los permisos y las sucursales que les marca el superusuario
export function usaPermisos(rol: Rol): boolean {
  return rol === 'ADMIN' || rol === 'INSTRUCTOR';
}

// Comodidad para ocultar opciones: la API vuelve a revisar cada permiso
export function puede(usuario: Perfil | null, ...permisos: Permiso[]): boolean {
  if (!usuario) return false;
  if (usuario.rol === 'SUPERUSUARIO') return true;
  if (!usaPermisos(usuario.rol)) return false;
  return permisos.some((permiso) => usuario.permisos.includes(permiso));
}
