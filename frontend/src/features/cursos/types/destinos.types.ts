export type TipoDestino = 'TODOS' | 'EMPRESA' | 'MARCA' | 'SUCURSAL' | 'EMPLEADO';

import type { ReferenciaSab } from '../../auth/types/auth.types';

// Solo viene la referencia de su tipo; area o puesto, si el destino filtra por ellos
export interface Destino {
  id: string;
  tipo: TipoDestino;
  empresa: ReferenciaSab | null;
  marca: ReferenciaSab | null;
  sucursal: (ReferenciaSab & { empresa: string }) | null;
  empleado: { sabUsuarioId: number; nombre: string; numeroEmpleado: string } | null;
  area: ReferenciaSab | null;
  puesto: ReferenciaSab | null;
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
  empleados: { sabUsuarioId: number; nombre: string; numeroEmpleado: string; sucursal: string; destinoIds: string[] }[];
}

export interface DatosDestino {
  tipo: TipoDestino;
  empresaId?: number;
  marcaId?: number;
  sucursalId?: number;
  sabUsuarioId?: number;
  areaId?: number;
  puestoId?: number;
  diasParaCompletar?: number;
  plazoExistente?: PlazoExistente;
  //al editar: confirma que algunos empleados dejan de recibir el curso
  confirmarSalida?: boolean;
}

export type PlazoExistente = 'CONSERVAR' | 'CAMBIAR' | 'IGUALAR';

//el destino le daria otro plazo a quien ya tiene el curso (409 DESTINO_CAMBIA_PLAZOS)
export interface CambioDePlazos {
  total: number;
  porDestino: { destinoId: string; empleados: number }[];
  //al editar: quienes solo lo reciben por este destino y tenian su plazo anterior
  soloPorEste?: number;
  nuevaFecha: string;
  //que pasaria al igualar: destinos que cambian sus dias y empleados que no estaban en el choque
  igualar: { destinos: number; otrosEmpleados: number; permitido: boolean };
}

//al editar, el cambio deja a algunos sin el curso (409 DESTINO_QUITA_EMPLEADOS)
export interface SalidaDeEmpleados {
  salen: number;
  entran: number;
}

// Un empleado que recibe el curso publicado, y por que destinos
export interface Asignado {
  sabUsuarioId: number;
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string | null;
  numeroEmpleado: string;
  sucursal: string;
  empresa: string;
  puesto: string | null;
  area: string | null;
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
