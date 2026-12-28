export type Rol = 'SUPERUSUARIO' | 'ADMIN' | 'INSTRUCTOR' | 'EMPLEADO';

//tiene que coincidir con PERMISOS del backend
export type Permiso =
  | 'MARCAS_GESTIONAR'
  | 'EMPLEADOS_VER'
  | 'EMPLEADOS_DESBLOQUEAR'
  | 'EMPLEADOS_ENTRAR_COMO'
  | 'CURSOS_GESTIONAR'
  | 'CURSOS_PUBLICAR'
  | 'CURSOS_ASIGNAR'
  | 'INTENTOS_OTORGAR'
  | 'CERTIFICADOS_VER'
  | 'REPORTES_VER'
  | 'ASISTENTE_USAR';

//algo que vive en SAB, con su id
export interface ReferenciaSab {
  id: number;
  nombre: string;
}

//de un catalogo de SAB, con lo inactivo marcado
export interface ElementoSab extends ReferenciaSab {
  activo: boolean;
}

export interface SucursalResumen extends ReferenciaSab {
  empresa: ReferenciaSab;
  marca: ReferenciaSab;
}

//respuesta de /auth/me y /perfil. los datos personales son los de SAB
export interface Perfil {
  id: string;
  sabUsuarioId: number;
  numeroEmpleado: string;
  rol: Rol;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  ultimoAccesoEn: string | null;
  //superusuario todos, administrador e instructor los fijos de su rol, empleado ninguno
  permisos: Permiso[];
  //administrador e instructor: donde operan
  sucursales: SucursalResumen[];
  //donde trabaja
  sucursal: SucursalResumen;
  fechaIngreso: string | null;
  puesto: ReferenciaSab | null;
  area: ReferenciaSab | null;
  //si el superusuario o un administrador entro como este empleado: solo puede ver
  entradoPor: { id: string; nombre: string } | null;
}
