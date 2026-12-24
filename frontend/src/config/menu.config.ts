import { Award, BadgeCheck, BookOpen, Bot, Building2, ChartNoAxesColumn, FileText, GraduationCap, House, Tag, UserRound, Users, type LucideIcon } from 'lucide-react';
import type { Perfil, Permiso, Rol } from '../features/auth/types/auth.types';
import { puede } from '../utils/permisos';

export type GrupoMenu = 'General' | 'Organización' | 'Formación' | 'Mi aprendizaje' | 'Cuenta';

export interface OpcionMenu {
  etiqueta: string;
  grupo: GrupoMenu;
  ruta: string;
  icono: LucideIcon;
  roles: Rol[];
  // Para el administrador: basta con uno. Sin permisos = cualquier administrador.
  permisos?: Permiso[];
  // Se oculta si el administrador tiene este permiso (Inicio cede su lugar al dashboard)
  sinPermiso?: Permiso;
  // Se oculta mientras el asistente esta apagado
  requiereAsistente?: boolean;
}

// Menu del panel. Solo lo que ya existe: cada iteracion agrega sus opciones.
const OPCIONES: OpcionMenu[] = [
  { etiqueta: 'Dashboard', grupo: 'General', ruta: '/panel', icono: ChartNoAxesColumn, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'], permisos: ['REPORTES_VER'] },
  { etiqueta: 'Inicio', grupo: 'General', ruta: '/panel', icono: House, roles: ['ADMIN', 'INSTRUCTOR'], sinPermiso: 'REPORTES_VER' },
  { etiqueta: 'Reportes', grupo: 'General', ruta: '/reportes', icono: FileText, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'], permisos: ['REPORTES_VER'] },
  { etiqueta: 'Empresas', grupo: 'Organización', ruta: '/empresas', icono: Building2, roles: ['SUPERUSUARIO'] },
  { etiqueta: 'Empleados', grupo: 'Organización', ruta: '/empleados', icono: Users, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'], permisos: ['EMPLEADOS_VER'] },
  { etiqueta: 'Marcas', grupo: 'Organización', ruta: '/marcas', icono: Tag, roles: ['SUPERUSUARIO', 'ADMIN'], permisos: ['MARCAS_GESTIONAR'] },
  {
    etiqueta: 'Cursos',
    grupo: 'Formación',
    ruta: '/cursos',
    icono: BookOpen,
    roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'],
    permisos: ['CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR'],
  },
  { etiqueta: 'Certificados', grupo: 'Formación', ruta: '/certificados', icono: Award, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'], permisos: ['CERTIFICADOS_VER'] },
  { etiqueta: 'Asistente', grupo: 'Formación', ruta: '/asistente', icono: Bot, roles: ['ADMIN', 'INSTRUCTOR'], permisos: ['ASISTENTE_USAR'], requiereAsistente: true },
  { etiqueta: 'Mis cursos', grupo: 'Mi aprendizaje', ruta: '/mis-cursos', icono: GraduationCap, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'] },
  { etiqueta: 'Mis certificados', grupo: 'Mi aprendizaje', ruta: '/mis-certificados', icono: BadgeCheck, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'] },
  { etiqueta: 'Asistente', grupo: 'Cuenta', ruta: '/configuracion/asistente', icono: Bot, roles: ['SUPERUSUARIO'] },
  { etiqueta: 'Mi perfil', grupo: 'Cuenta', ruta: '/perfil', icono: UserRound, roles: ['SUPERUSUARIO', 'ADMIN', 'INSTRUCTOR'] },
];

//nombre de la seccion a la que pertenece una ruta: /empleados/12 -> Empleados
export function seccionDeRuta(ruta: string): string | undefined {
  let elegida: OpcionMenu | undefined;
  for (const opcion of OPCIONES) {
    const coincide = opcion.ruta === '/panel' ? ruta === '/panel' : ruta === opcion.ruta || ruta.startsWith(`${opcion.ruta}/`);
    if (coincide && (!elegida || opcion.ruta.length > elegida.ruta.length)) elegida = opcion;
  }
  return elegida?.etiqueta;
}

function opcionesDeMenu(usuario: Perfil, asistenteDisponible: boolean): OpcionMenu[] {
  return OPCIONES.filter(
    (opcion) =>
      opcion.roles.includes(usuario.rol) &&
      (!opcion.requiereAsistente || asistenteDisponible) &&
      (!opcion.permisos || puede(usuario, ...opcion.permisos)) &&
      (!opcion.sinPermiso || !puede(usuario, opcion.sinPermiso)),
  );
}

// Opciones agrupadas en el orden del menu
export function gruposDeMenu(usuario: Perfil, asistenteDisponible: boolean): { grupo: GrupoMenu; opciones: OpcionMenu[] }[] {
  const grupos: { grupo: GrupoMenu; opciones: OpcionMenu[] }[] = [];
  for (const opcion of opcionesDeMenu(usuario, asistenteDisponible)) {
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.grupo === opcion.grupo) ultimo.opciones.push(opcion);
    else grupos.push({ grupo: opcion.grupo, opciones: [opcion] });
  }
  return grupos;
}

export const NOMBRE_ROL: Record<Rol, string> = {
  SUPERUSUARIO: 'Superusuario',
  ADMIN: 'Administrador',
  INSTRUCTOR: 'Instructor',
  EMPLEADO: 'Empleado',
};
