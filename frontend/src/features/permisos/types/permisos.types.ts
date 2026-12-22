import type { Permiso, Rol, SucursalResumen } from '../../auth/types/auth.types';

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

//el rol y las sucursales vienen de SAB y aqui solo se consultan
export interface PermisosPersona {
  rol: Rol;
  permisos: Permiso[];
  sucursales: SucursalResumen[];
}

//lo minimo de la persona para el encabezado
export interface PersonaPermisos {
  sabUsuarioId: number;
  numeroEmpleado: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  activo: boolean;
  empresa: { id: number; nombre: string };
}
