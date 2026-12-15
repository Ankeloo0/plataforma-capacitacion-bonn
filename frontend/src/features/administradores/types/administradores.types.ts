import type { Permiso, Rol } from '../../auth/types/auth.types';

export type RolAdministrador = Extract<Rol, 'ADMIN' | 'INSTRUCTOR'>;

//tambien los instructores: misma cuenta, con menos permisos posibles
export interface Administrador {
  id: string;
  rol: RolAdministrador;
  // Con que entra; null si se creo antes de los numeros de empleado y aun no se le asignan
  empresaId: string | null;
  numeroEmpleado: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  activo: boolean;
  bloqueadoHasta: string | null;
  debeCambiarPassword: boolean;
  ultimoAccesoEn: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

export interface AdministradorResumen extends Administrador {
  empresa: { id: string; nombre: string } | null;
  totalPermisos: number;
  totalSucursales: number;
}

export interface SucursalDeAlcance {
  id: string;
  nombre: string;
  activo: boolean;
  empresa: { id: string; nombre: string; activo: boolean };
  marca: { id: string; nombre: string };
}

export interface AdministradorDetalle extends Administrador {
  empresa: { id: string; nombre: string } | null;
  permisos: Permiso[];
  sucursales: SucursalDeAlcance[];
}

export interface DatosAdministrador {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  empresaId: string;
  numeroEmpleado: string;
}

export interface FiltrosAdministradores {
  page: number;
  limit: number;
  search: string;
  activo: 'todos' | 'true' | 'false';
  rol: 'todos' | RolAdministrador;
}

export type GrupoPermisos = 'CATALOGOS' | 'EMPLEADOS' | 'CURSOS' | 'RESULTADOS' | 'ASISTENTE';

export interface DescripcionPermiso {
  permiso: Permiso;
  grupo: GrupoPermisos;
  nombre: string;
  descripcion: string;
  alcance: 'TODA_LA_PLATAFORMA' | 'SUS_SUCURSALES';
}

export interface PlantillaPermisos {
  clave: string;
  nombre: string;
  permisos: Permiso[];
}

export interface CatalogoPermisos {
  permisos: DescripcionPermiso[];
  plantillas: PlantillaPermisos[];
  //los unicos que admite un instructor
  permisosInstructor: Permiso[];
}
