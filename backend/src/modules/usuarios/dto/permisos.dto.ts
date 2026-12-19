import { ArrayMaxSize, IsArray, IsIn } from 'class-validator';
import { TODOS_LOS_PERMISOS, type GrupoPermisos, type Permiso } from '../../../common/constants/permisos.js';
import type { Rol } from '../../../common/constants/roles.js';
import type { SucursalResumenDto } from './perfil-response.dto.js';

//la pantalla envia la lista completa
export class ReemplazarPermisosDto {
  @IsArray()
  @ArrayMaxSize(TODOS_LOS_PERMISOS.length)
  @IsIn(TODOS_LOS_PERMISOS, { each: true, message: 'Uno de los permisos no existe.' })
  permisos: Permiso[];
}

//el rol y las sucursales son de consulta: se cambian en SAB
export class PermisosPersonaDto {
  rol: Rol;
  permisos: Permiso[];
  sucursales: SucursalResumenDto[];
}

export class DescripcionPermisoDto {
  permiso: Permiso;
  grupo: GrupoPermisos;
  nombre: string;
  descripcion: string;
  alcance: 'TODA_LA_PLATAFORMA' | 'SUS_SUCURSALES';
}

export class PlantillaPermisosDto {
  clave: string;
  nombre: string;
  permisos: Permiso[];
}

export class CatalogoPermisosDto {
  permisos: DescripcionPermisoDto[];
  plantillas: PlantillaPermisosDto[];
  permisosInstructor: Permiso[];
}
