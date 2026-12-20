import { urlArchivo } from '../../archivos/url-archivo.js';
import type { CursoDetalle } from '../cursos.repository.js';
import type { EstadoCurso } from '../entities/curso.entity.js';

export interface AccionesCurso {
  puedeEditar: boolean;
  puedePublicar: boolean;
  puedeArchivar: boolean;
  puedeEliminar: boolean;
}

export class CursoResponseDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  //null = la interfaz muestra la portada generica
  portadaUrl: string | null;
  //suma de la duracion de sus videos; 0 si todavia no tiene
  duracionHoras: number;
  esObligatorio: boolean;
  fechaLimite: string | null;
  calificacionMinima: number;
  estado: EstadoCurso;
  publicadoEn: string | null;
  //si quien consulta puede editarlo: la interfaz muestra o no la accion Editar
  puedeEditar: boolean;
  //publicar y reactivar
  puedePublicar: boolean;
  puedeArchivar: boolean;
  //eliminar un borrador
  puedeEliminar: boolean;
  //al publicar o reactivar: a cuantos empleados les llego por primera vez
  empleadosNuevos?: number;
  //quien lo creo y quien lo modifico por ultima vez. actualizadoEn tambien sirve para no pisar otra edicion
  creadoEn: string;
  creadoPor: string | null;
  actualizadoEn: string;
  actualizadoPor: string | null;

  static desde({ curso, creadoPorSabId, actualizadoPorSabId }: CursoDetalle, acciones: AccionesCurso, nombres: Map<number, string>): CursoResponseDto {
    return {
      id: curso.id,
      titulo: curso.titulo,
      descripcion: curso.descripcion,
      portadaUrl: urlArchivo(curso.imagenArchivoId),
      duracionHoras: Number(curso.duracionHoras),
      esObligatorio: curso.esObligatorio,
      fechaLimite: curso.fechaLimite,
      calificacionMinima: Number(curso.calificacionMinima),
      estado: curso.estado,
      publicadoEn: curso.publicadoEn?.toISOString() ?? null,
      ...acciones,
      creadoEn: curso.creadoEn.toISOString(),
      creadoPor: nombres.get(creadoPorSabId) ?? null,
      actualizadoEn: curso.actualizadoEn.toISOString(),
      actualizadoPor: actualizadoPorSabId === null ? null : (nombres.get(actualizadoPorSabId) ?? null),
    };
  }
}
