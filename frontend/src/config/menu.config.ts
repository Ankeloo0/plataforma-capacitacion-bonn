import { Award, BookOpen, Building2, ChartNoAxesColumn, House, Layers, ShieldCheck, Tag, UserRound, Users, type LucideIcon } from 'lucide-react';
import type { Perfil, Permiso, Rol } from '../features/auth/types/auth.types';
import { puede } from '../utils/permisos';

export interface OpcionMenu {
  etiqueta: string;
  ruta: string;
  icono: LucideIcon;
  roles: Rol[];
  // Para el administrador: basta con uno. Sin permisos = cualquier administrador.
  permisos?: Permiso[];
  // Se oculta si el administrador tiene este permiso (Inicio cede su lugar al dashboard)
  sinPermiso?: Permiso;
}

// Menu del panel. Solo lo que ya existe: cada iteracion agrega sus opciones.
const OPCIONES: OpcionMenu[] = [
  { etiqueta: 'Dashboard', ruta: '/panel', icono: ChartNoAxesColumn, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['REPORTES_VER'] },
  { etiqueta: 'Inicio', ruta: '/panel', icono: House, roles: ['ADMIN'], sinPermiso: 'REPORTES_VER' },
  { etiqueta: 'Empresas', ruta: '/empresas', icono: Building2, roles: ['SUPERUSUARIO'] },
  { etiqueta: 'Empleados', ruta: '/empleados', icono: Users, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['EMPLEADOS_VER'] },
  { etiqueta: 'Áreas y puestos', ruta: '/catalogo', icono: Layers, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['CATALOGO_GESTIONAR'] },
  { etiqueta: 'Marcas', ruta: '/marcas', icono: Tag, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['MARCAS_GESTIONAR'] },
  {
    etiqueta: 'Cursos',
    ruta: '/cursos',
    icono: BookOpen,
    roles: ['SUPERUSUARIO', 'ADMIN'],
    permisos: ['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR'],
  },
  { etiqueta: 'Certificados', ruta: '/certificados', icono: Award, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['CERTIFICADOS_VER'] },
  { etiqueta: 'Administradores', ruta: '/administradores', icono: ShieldCheck, roles: ['SUPERUSUARIO'] },
  { etiqueta: 'Mi perfil', ruta: '/perfil', icono: UserRound, roles: ['SUPERUSUARIO', 'ADMIN'] },
];

export function opcionesDeMenu(usuario: Perfil): OpcionMenu[] {
  return OPCIONES.filter(
    (opcion) =>
      opcion.roles.includes(usuario.rol) &&
      (!opcion.permisos || puede(usuario, ...opcion.permisos)) &&
      (!opcion.sinPermiso || !puede(usuario, opcion.sinPermiso)),
  );
}

export const NOMBRE_ROL: Record<Rol, string> = {
  SUPERUSUARIO: 'Superusuario',
  ADMIN: 'Administrador',
  EMPLEADO: 'Empleado',
};
