import type { CursoDelEmpleado } from '../../asignaciones/asignaciones.repository.js';
import { urlArchivo } from '../../archivos/archivos.service.js';
import type { MaterialResponseDto, TemaResponseDto } from '../../cursos/dto/contenido-response.dto.js';
import type { ConteoAvance } from '../aprendizaje.repository.js';
import { type EstadoTema, porcentajeAvance } from '../avance.js';

//completado llega con los certificados
export const ESTADOS_MI_CURSO = { NO_INICIADO: 'NO_INICIADO', EN_PROCESO: 'EN_PROCESO', VENCIDO: 'VENCIDO' } as const;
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
  temasCompletados: number;
  // De 0 a 100
  avance: number;
  // vencido si la fecha ya paso; en proceso si tiene avance
  estado: EstadoMiCurso;

  static desde(c: CursoDelEmpleado, conteo: ConteoAvance): MiCursoResponseDto {
    const avance = porcentajeAvance(conteo);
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
      temasCompletados: conteo.temasCompletados,
      avance,
      estado: c.vencido ? ESTADOS_MI_CURSO.VENCIDO : avance > 0 ? ESTADOS_MI_CURSO.EN_PROCESO : ESTADOS_MI_CURSO.NO_INICIADO,
    };
  }
}

// Bloqueado: no se abre hasta completar los temas anteriores; un material, hasta completar
//los anteriores de su tema
export type TemaConAvance = Omit<TemaResponseDto, 'materiales'> & {
  estado: EstadoTema;
  //posicionSegundos: donde se quedo en un video; null si no lo ha reproducido o no es video
  materiales: (MaterialResponseDto & { completado: boolean; bloqueado: boolean; posicionSegundos: number | null })[];
};

export class MiCursoDetalleResponseDto extends MiCursoResponseDto {
  // Temas visibles en orden con su estado, cada uno con sus materiales visibles y si ya los completo
  contenido: TemaConAvance[];

  static conContenido(
    c: CursoDelEmpleado,
    conteo: ConteoAvance,
    contenido: TemaResponseDto[],
    avance: { estados: Map<string, EstadoTema>; completados: Set<string>; bloqueados: Set<string>; posiciones: Map<string, number> },
  ): MiCursoDetalleResponseDto {
    const { estados, completados, bloqueados, posiciones } = avance;
    return Object.assign(MiCursoResponseDto.desde(c, conteo), {
      contenido: contenido.map((tema) =>
        Object.assign({}, tema, {
          estado: estados.get(tema.id)!,
          materiales: tema.materiales.map((m) =>
            Object.assign({}, m, {
              completado: completados.has(m.id),
              bloqueado: bloqueados.has(m.id),
              posicionSegundos: posiciones.get(m.id) ?? null,
            }),
          ),
        }),
      ),
    });
  }
}
