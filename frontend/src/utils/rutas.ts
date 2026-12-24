import type { Rol } from '../features/auth/types/auth.types';

const INICIO_POR_ROL: Record<Rol, string> = {
  SUPERUSUARIO: '/panel',
  ADMIN: '/panel',
  INSTRUCTOR: '/panel',
  EMPLEADO: '/',
};

export function rutaInicio(rol: Rol): string {
  return INICIO_POR_ROL[rol];
}

//el empleado ve sus cursos en su inicio; administrador e instructor, en su propia pagina del panel
export function rutaMisCursos(rol: Rol): string {
  return rol === 'EMPLEADO' ? '/' : '/mis-cursos';
}
