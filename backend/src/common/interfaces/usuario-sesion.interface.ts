import type { Permiso } from '../constants/permisos.js';
import type { Rol } from '../constants/roles.js';

//sucursales en las que opera un administrador. sinLimite solo para el superusuario.
export interface Alcance {
  sinLimite: boolean;
  sucursalIds: string[];
}

//request.user despues de validar el jwt. permisos y alcance se leen de la base en cada peticion
export interface UsuarioSesion {
  id: string;
  rol: Rol;
  debeCambiarPassword: boolean;
  permisos: Permiso[];
  alcance: Alcance;
  //solo el empleado tiene sucursal
  sucursalId: string | null;
  //solo si el superusuario o un administrador entro como este empleado
  entradoPor?: { id: string; nombre: string; accesoId: string };
}
