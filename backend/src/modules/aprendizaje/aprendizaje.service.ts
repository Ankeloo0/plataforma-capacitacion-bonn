import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import type { MaterialResponseDto } from '../cursos/dto/contenido-response.dto.js';
import { TIPOS_MATERIAL } from '../cursos/entities/material.entity.js';
import { TemasService } from '../cursos/temas.service.js';
import { AprendizajeRepository, type ConteoAvance, type EvaluacionDelEmpleado } from './aprendizaje.repository.js';
import {
  estadoDeEvaluacion,
  estadoDeTemas,
  type EstadoEvaluacion,
  ESTADOS_TEMA,
  evaluacionHabilitada,
  intentosRestantes,
  materialesBloqueados,
} from './avance.js';
import type { QueryMisCursosDto } from './dto/mis-cursos.dto.js';
import type { ResumenEmpleadoDto } from './dto/resumen-empleado.dto.js';
import { MiCursoDetalleResponseDto, MiCursoResponseDto } from './dto/mi-curso-response.dto.js';

const CURSO_NO_ENCONTRADO = { message: 'Este curso no existe o no lo tienes asignado.', code: 'CURSO_NO_ENCONTRADO' };
const MATERIAL_NO_ENCONTRADO = { message: 'Este material no existe o ya no está disponible.', code: 'MATERIAL_NO_ENCONTRADO' };

export type EvaluacionConEstado = EvaluacionDelEmpleado & { estado: EstadoEvaluacion; intentosRestantes: number | null };

const SIN_AVANCE: ConteoAvance = { materiales: 0, completados: 0, evaluaciones: 0, aprobadas: 0, temasCompletados: 0 };

//los cursos del empleado: solo los publicados que recibe hoy por algun destino, con su avance
@Injectable()
export class AprendizajeService {
  private readonly zonaHoraria: string;

  constructor(
    private readonly aprendizajeRepository: AprendizajeRepository,
    private readonly asignacionesService: AsignacionesService,
    private readonly temasService: TemasService,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
  }

  //resumen del empleado de la sesion
  async miResumen(actor: UsuarioSesion): Promise<ResumenEmpleadoDto> {
    return this.resumenDe(await this.exigirEmpleado(actor.id));
  }

  //quien lo pide ya comprobo que el empleado esta en su alcance
  resumenDe(empleadoId: string): Promise<ResumenEmpleadoDto> {
    return this.aprendizajeRepository.resumen(empleadoId, this.zonaHoraria);
  }

  async misCursos(filtros: QueryMisCursosDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<MiCursoResponseDto>> {
    const { cursos, total } = await this.asignacionesService.cursosDeEmpleado(actor.id, {
      search: filtros.search,
      obligatorio: filtros.obligatorio,
      porVencer: filtros.porVencer,
      enProceso: filtros.enProceso,
      completados: filtros.completados,
      pendientes: filtros.pendientes,
      offset: filtros.offset,
      limit: filtros.limit,
    });
    const conteos =
      cursos.length === 0
        ? new Map<string, ConteoAvance>()
        : await this.aprendizajeRepository.conteos(
            await this.exigirEmpleado(actor.id),
            cursos.map((c) => c.id),
          );
    return PaginatedResponseDto.crear(cursos.map((c) => MiCursoResponseDto.desde(c, conteos.get(c.id) ?? SIN_AVANCE)), total, filtros);
  }

  //un curso que no recibe responde 404, como si no existiera
  async miCurso(cursoId: string, actor: UsuarioSesion): Promise<MiCursoDetalleResponseDto> {
    const { cursos } = await this.asignacionesService.cursosDeEmpleado(actor.id, { cursoId, offset: 0, limit: 1 });
    if (cursos.length === 0) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    const empleadoId = await this.exigirEmpleado(actor.id);
    const { contenido, completados, estados, evaluaciones } = await this.avanceDe(empleadoId, cursoId);
    const posiciones = await this.aprendizajeRepository.posiciones(empleadoId, cursoId);
    const conteo = (await this.aprendizajeRepository.conteos(empleadoId, [cursoId])).get(cursoId) ?? SIN_AVANCE;
    const bloqueados = materialesBloqueados(contenido, estados, completados);
    return MiCursoDetalleResponseDto.conContenido(cursos[0], conteo, contenido, { estados, completados, bloqueados, posiciones, evaluaciones });
  }

  //null si el empleado no recibe el curso
  async evaluacionesDelCurso(cursoId: string, usuarioId: string): Promise<EvaluacionConEstado[] | null> {
    if (!(await this.asignacionesService.empleadoTieneCurso(usuarioId, cursoId))) return null;
    const { evaluaciones } = await this.avanceDe(await this.exigirEmpleado(usuarioId), cursoId);
    return evaluaciones;
  }

  //cada vez que el empleado abre un material
  async registrarConsulta(materialId: string, actor: UsuarioSesion): Promise<void> {
    const { empleadoId } = await this.exigirMaterialDisponible(materialId, actor);
    await this.aprendizajeRepository.registrarConsulta(empleadoId, materialId);
  }

  //al mostrar la imagen o al abrir el pdf, el documento o el enlace
  async completar(materialId: string, actor: UsuarioSesion): Promise<void> {
    const { empleadoId } = await this.exigirMaterialDisponible(materialId, actor);
    await this.aprendizajeRepository.completar(empleadoId, materialId);
  }

  //mientras ve un video, para continuar desde ahi al volver
  async guardarPosicion(materialId: string, segundos: number, actor: UsuarioSesion): Promise<void> {
    const { empleadoId, material } = await this.exigirMaterialDisponible(materialId, actor);
    if (material.tipo !== TIPOS_MATERIAL.VIDEO) {
      throw new UnprocessableEntityException({ message: 'Solo los videos guardan dónde te quedaste.', code: 'MATERIAL_NO_ES_VIDEO' });
    }
    await this.aprendizajeRepository.guardarPosicion(empleadoId, materialId, segundos);
  }

  //el material es visible, de un curso que recibe y de un tema desbloqueado; la interfaz tambien lo bloquea
  private async exigirMaterialDisponible(
    materialId: string,
    actor: UsuarioSesion,
  ): Promise<{ empleadoId: string; material: MaterialResponseDto }> {
    const cursoId = await this.aprendizajeRepository.cursoDeMaterial(materialId);
    if (!cursoId || !(await this.asignacionesService.empleadoTieneCurso(actor.id, cursoId))) {
      throw new NotFoundException(MATERIAL_NO_ENCONTRADO);
    }
    const contenido = await this.temasService.contenidoVisible(cursoId);
    const tema = contenido.find((t) => t.materiales.some((m) => m.id === materialId));
    if (!tema) throw new NotFoundException(MATERIAL_NO_ENCONTRADO);
    const material = tema.materiales.find((m) => m.id === materialId)!;

    const empleadoId = await this.exigirEmpleado(actor.id);
    const { completados, estados } = await this.avanceDe(empleadoId, cursoId);
    if (estados.get(tema.id) === ESTADOS_TEMA.BLOQUEADO) {
      throw new UnprocessableEntityException({
        message: 'Este tema todavía está bloqueado: completa los temas anteriores para abrirlo.',
        code: 'TEMA_BLOQUEADO',
      });
    }
    if (materialesBloqueados(contenido, estados, completados).has(materialId)) {
      throw new UnprocessableEntityException({
        message: 'Este material todavía está bloqueado: completa los anteriores del tema para abrirlo.',
        code: 'MATERIAL_BLOQUEADO',
      });
    }
    return { empleadoId, material };
  }

  //un tema con evaluacion pendiente no esta completado, aunque tenga todos sus materiales
  private async avanceDe(empleadoId: string, cursoId: string) {
    const contenido = await this.temasService.contenidoVisible(cursoId);
    const completados = new Set(await this.aprendizajeRepository.completados(empleadoId, cursoId));
    const filas = await this.aprendizajeRepository.evaluaciones(empleadoId, cursoId);
    const pendientes = new Set(filas.filter((e) => e.temaId && !e.aprobada).map((e) => e.temaId!));
    const estados = estadoDeTemas(contenido, completados, pendientes);
    const evaluaciones: EvaluacionConEstado[] = filas.map((e) => ({
      ...e,
      estado: estadoDeEvaluacion(e, evaluacionHabilitada(e.temaId, contenido, estados, completados)),
      intentosRestantes: intentosRestantes(e),
    }));
    return { contenido, completados, estados, evaluaciones };
  }

  //la sesion es de un empleado (rol EMPLEADO); su fila en empleados guarda el avance
  async exigirEmpleado(usuarioId: string): Promise<string> {
    const empleadoId = await this.aprendizajeRepository.empleadoDe(usuarioId);
    if (!empleadoId) throw new NotFoundException(CURSO_NO_ENCONTRADO);
    return empleadoId;
  }
}
