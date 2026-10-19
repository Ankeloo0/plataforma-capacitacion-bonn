import { Injectable, NotFoundException } from '@nestjs/common';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { TemasService } from '../cursos/temas.service.js';
import type { QueryMisCursosDto } from './dto/mis-cursos.dto.js';
import { MiCursoDetalleResponseDto, MiCursoResponseDto } from './dto/mi-curso-response.dto.js';

//los cursos del empleado: solo los publicados que recibe hoy por algun destino
@Injectable()
export class AprendizajeService {
  constructor(
    private readonly asignacionesService: AsignacionesService,
    private readonly temasService: TemasService,
  ) {}

  async misCursos(filtros: QueryMisCursosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<MiCursoResponseDto>> {
    const { cursos, total } = await this.asignacionesService.cursosDeEmpleado(actor.id, {
      search: filtros.search,
      obligatorio: filtros.obligatorio,
      porVencer: filtros.porVencer,
      offset: filtros.offset,
      limit: filtros.limit,
    });
    return PaginatedResponseDto.crear(cursos.map((c) => MiCursoResponseDto.desde(c)), total, filtros);
  }

  //un curso que no recibe responde 404, como si no existiera
  async miCurso(cursoId: string, actor: UsuarioSesion): Promise<MiCursoDetalleResponseDto> {
    const { cursos } = await this.asignacionesService.cursosDeEmpleado(actor.id, { cursoId, offset: 0, limit: 1 });
    if (cursos.length === 0) throw new NotFoundException({ message: 'Este curso no existe o no lo tienes asignado.', code: 'CURSO_NO_ENCONTRADO' });
    return MiCursoDetalleResponseDto.conContenido(cursos[0], await this.temasService.contenidoVisible(cursoId));
  }
}
