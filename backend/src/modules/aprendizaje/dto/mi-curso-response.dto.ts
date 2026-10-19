import type { CursoDelEmpleado } from '../../asignaciones/asignaciones.repository.js';
import { urlArchivo } from '../../archivos/archivos.service.js';
import type { TemaResponseDto } from '../../cursos/dto/contenido-response.dto.js';

//el avance llega con el registro de materiales completados; por ahora un curso no se ha iniciado o ya vencio
export const ESTADOS_MI_CURSO = { NO_INICIADO: 'NO_INICIADO', VENCIDO: 'VENCIDO' } as const;
export type EstadoMiCurso = (typeof ESTADOS_MI_CURSO)[keyof typeof ESTADOS_MI_CURSO];

export class MiCursoResponseDto {
  id: string;
  titulo: string;
  descripcion: string | null;
  // null = la interfaz muestra la portada generica
  portadaUrl: string | null;
  duracionHoras: number;
  esObligatorio: boolean;
  // La que vale para este empleado: la fija del curso o la de su asignacion
  fechaLimite: string | null;
  // Cuando le llego el curso; null si todavia no se le asigna fecha
  asignadoEn: string | null;
  // Temas visibles
  temas: number;
  estado: EstadoMiCurso;

  static desde(c: CursoDelEmpleado): MiCursoResponseDto {
    return {
      id: c.id,
      titulo: c.titulo,
      descripcion: c.descripcion,
      portadaUrl: urlArchivo(c.imagenArchivoId),
      duracionHoras: c.duracionHoras,
      esObligatorio: c.esObligatorio,
      fechaLimite: c.fechaLimite,
      asignadoEn: c.asignadoEn ? new Date(c.asignadoEn).toISOString() : null,
      temas: c.temas,
      estado: c.vencido ? ESTADOS_MI_CURSO.VENCIDO : ESTADOS_MI_CURSO.NO_INICIADO,
    };
  }
}

export class MiCursoDetalleResponseDto extends MiCursoResponseDto {
  // Temas visibles en orden, cada uno con sus materiales visibles
  contenido: TemaResponseDto[];

  static conContenido(c: CursoDelEmpleado, contenido: TemaResponseDto[]): MiCursoDetalleResponseDto {
    return Object.assign(MiCursoResponseDto.desde(c), { contenido });
  }
}
