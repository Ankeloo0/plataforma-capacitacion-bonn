import type { ReferenciaSab, Rol } from '../../auth/types/auth.types';

//los datos personales y laborales son los de SAB; foto, bloqueo y ultimo acceso, de la plataforma
export interface Empleado {
  sabUsuarioId: number;
  numeroEmpleado: string;
  fechaIngreso: string | null;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  fotoUrl: string | null;
  //administrador e instructor tambien son personas de SAB y toman cursos
  rol: Exclude<Rol, 'SUPERUSUARIO'>;
  activo: boolean;
  bloqueadoHasta: string | null;
  ultimoAccesoEn: string | null;
  puesto: ReferenciaSab | null;
  area: ReferenciaSab | null;
  sucursal: ReferenciaSab;
  empresa: ReferenciaSab;
  marca: ReferenciaSab;
}

export interface FiltrosEmpleados {
  page: number;
  limit: number;
  search: string;
  areaId: string;
  puestoId: string;
  rol: 'todos' | Empleado['rol'];
  activo: 'todos' | 'true' | 'false';
}

//un curso publicado que se puede asignar al empleado; asignado = ya le llega por algun destino
export interface CursoAsignable {
  id: string;
  titulo: string;
  portadaUrl: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  asignado: boolean;
}
