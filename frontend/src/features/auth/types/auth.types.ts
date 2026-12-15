export type Rol = 'SUPERUSUARIO' | 'ADMIN' | 'INSTRUCTOR' | 'EMPLEADO';

// Catalogo de permisos de un administrador
export type Permiso =
  | 'MARCAS_GESTIONAR'
  | 'CATALOGO_GESTIONAR'
  | 'EMPLEADOS_VER'
  | 'EMPLEADOS_GESTIONAR'
  | 'EMPLEADOS_RESTABLECER_PASSWORD'
  | 'EMPLEADOS_ENTRAR_COMO'
  | 'CURSOS_GESTIONAR'
  | 'CURSOS_PUBLICAR'
  | 'CURSOS_ASIGNAR'
  | 'INTENTOS_OTORGAR'
  | 'CERTIFICADOS_VER'
  | 'REPORTES_VER'
  | 'ASISTENTE_USAR';

export interface SucursalResumen {
  id: string;
  nombre: string;
  empresa: { id: string; nombre: string };
  marca: { id: string; nombre: string };
}

// Empresas activas para el inicio de sesion (/auth/empresas)
export interface EmpresaLogin {
  id: string;
  nombre: string;
}

// Datos laborales del empleado
export interface DatosLaborales {
  fechaIngreso: string;
  puesto: { id: string; nombre: string };
  area: { id: string; nombre: string };
}

// Respuesta de /auth/me y /perfil
export interface Perfil {
  id: string;
  // Datos de acceso de los tres roles; null en un administrador que aun no tiene numero
  numeroEmpleado: string | null;
  empresa: { id: string; nombre: string } | null;
  rol: Rol;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  debeCambiarPassword: boolean;
  ultimoAccesoEn: string | null;
  // Superusuario: todos; administrador: los que le marco el superusuario; empleado: ninguno
  permisos: Permiso[];
  // Administrador: las sucursales activas en las que opera
  sucursales: SucursalResumen[];
  // Empleado: su sucursal y sus datos laborales
  sucursal: SucursalResumen | null;
  empleado: DatosLaborales | null;
  //si el superusuario o un administrador entro como este empleado: solo puede ver
  entradoPor: { id: string; nombre: string } | null;
}
