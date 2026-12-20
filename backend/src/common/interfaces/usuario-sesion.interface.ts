import type { Permiso } from '../constants/permisos.js';
import type { Rol } from '../constants/roles.js';
import type { PersonaSab } from '../../modules/sab/sab.repository.js';

//ids de SAB de las sucursales en las que opera un administrador. sinLimite solo para el superusuario.
export interface Alcance {
  sinLimite: boolean;
  sucursalIds: number[];
}

//request.user despues de validar el jwt. persona, rol y sucursales se leen de SAB en cada peticion
export interface UsuarioSesion {
  id: string;
  rol: Rol;
  permisos: Permiso[];
  alcance: Alcance;
  persona: PersonaSab;
  //solo si el superusuario o un administrador entro como este empleado
  entradoPor?: { id: string; nombre: string; accesoId: string };
}
