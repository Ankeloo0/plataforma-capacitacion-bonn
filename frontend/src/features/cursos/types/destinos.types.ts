export type TipoDestino = 'TODOS' | 'EMPRESA' | 'MARCA' | 'SUCURSAL' | 'EMPLEADO';

interface Ref {
  id: string;
  nombre: string;
}

// Solo viene la referencia de su tipo; area o puesto, si el destino filtra por ellos
export interface Destino {
  id: string;
  tipo: TipoDestino;
  empresa: Ref | null;
  marca: Ref | null;
  sucursal: (Ref & { empresa: string }) | null;
  empleado: { id: string; nombre: string; numeroEmpleado: string } | null;
  area: Ref | null;
  puesto: (Ref & { area: string }) | null;
  // null = sin plazo, o el curso usa fecha fija
  diasParaCompletar: number | null;
  // Empleados activos a los que llega; al administrador solo se le cuentan los de sus sucursales
  empleados: number;
  puedeRetirar: boolean;
  creadoEn: string;
  creadoPor: string;
  //solo al agregarlo: a cuantos empleados les llego el curso por primera vez
  empleadosNuevos?: number;
}

//empleados que reciben el curso por mas de un destino: los primeros, y total dice cuantos son en realidad
export interface Repetidos {
  total: number;
  empleados: { id: string; nombre: string; numeroEmpleado: string; sucursal: string; destinoIds: string[] }[];
}

export interface DatosDestino {
  tipo: TipoDestino;
  empresaId?: string;
  marcaId?: string;
  sucursalId?: string;
  empleadoId?: string;
  areaId?: string;
  puestoId?: string;
  diasParaCompletar?: number;
  plazoExistente?: PlazoExistente;
}

export type PlazoExistente = 'CONSERVAR' | 'CAMBIAR' | 'IGUALAR';

//el destino le daria otro plazo a quien ya tiene el curso (409 DESTINO_CAMBIA_PLAZOS)
export interface CambioDePlazos {
  total: number;
  porDestino: { destinoId: string; empleados: number }[];
  nuevaFecha: string;
  //que pasaria al igualar: destinos que cambian sus dias y empleados que no estaban en el choque
  igualar: { destinos: number; otrosEmpleados: number; permitido: boolean };
}

// Un empleado que recibe el curso publicado, y por que destinos
export interface Asignado {
  empleadoId: string;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  numeroEmpleado: string;
  sucursal: string;
  empresa: string;
  puesto: string;
  area: string;
  asignadoEn: string | null;
  // La que vale para el: la fija del curso o la de su asignacion. null = sin plazo.
  fechaLimite: string | null;
  destinoIds: string[];
}

export interface FiltrosAsignados {
  page: number;
  limit: number;
  search: string;
}
