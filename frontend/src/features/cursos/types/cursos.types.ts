import type { Auditoria } from '../../../types/api.types';

export type EstadoCurso = 'BORRADOR' | 'PUBLICADO' | 'ARCHIVADO';

export interface Curso extends Auditoria {
  id: string;
  titulo: string;
  descripcion: string | null;
  // null = portada generica
  portadaUrl: string | null;
  // La calcula el sistema con sus videos; 0 si todavia no tiene
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  calificacionMinima: number;
  estado: EstadoCurso;
  publicadoEn: string | null;
  puedeEditar: boolean;
  //publicar y reactivar
  puedePublicar: boolean;
  puedeArchivar: boolean;
  //eliminar el borrador
  puedeEliminar: boolean;
  //al publicar o reactivar: a cuantos empleados les llego por primera vez
  empleadosNuevos?: number;
}

export interface DatosCurso {
  titulo: string;
  descripcion: string | null;
  esObligatorio: boolean;
  fechaLimite: string | null;
  calificacionMinima: number;
}

export interface FiltrosCursos {
  page: number;
  limit: number;
  search: string;
  estado: 'todos' | EstadoCurso;
  //cursos con algun destino que llega a esa marca o sucursal; '' = todas
  marcaId: string;
  sucursalId: string;
}
