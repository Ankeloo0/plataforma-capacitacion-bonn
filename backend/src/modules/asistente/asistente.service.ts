import { ForbiddenException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ROLES } from '../../common/constants/roles.js';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { AprendizajeService } from '../aprendizaje/aprendizaje.service.js';
import { QueryMisCursosDto } from '../aprendizaje/dto/mis-cursos.dto.js';
import { AsignacionesService } from '../asignaciones/asignaciones.service.js';
import { ConfiguracionAsistenteService } from './configuracion-asistente.service.js';
import { ContenidoRepository, type CursoConsultable } from './contenido.repository.js';
import { ConversacionesRepository } from './conversaciones.repository.js';
import type { EstadoAsistenteDto } from './dto/configuracion-asistente-response.dto.js';
import { ConversacionDetalleResponseDto, ConversacionResponseDto } from './dto/conversacion.dto.js';
import { type ConexionLlm, ErrorLlm, LlmService, type MensajeLlm } from './llm.service.js';
import { armarMensajes, type CursoEnLista, CURSOS_EN_LISTA, MAX_FRAGMENTOS } from './prompt.js';

const LIMITE_RESPUESTA_MS = 45_000;
const LARGO_TITULO = 80;

@Injectable()
export class AsistenteService {
  private readonly logger = new Logger(AsistenteService.name);

  constructor(
    private readonly configuracionService: ConfiguracionAsistenteService,
    private readonly conversacionesRepository: ConversacionesRepository,
    private readonly contenidoRepository: ContenidoRepository,
    private readonly aprendizajeService: AprendizajeService,
    private readonly asignacionesService: AsignacionesService,
    private readonly llm: LlmService,
    private readonly config: ConfigService,
  ) {}

  //quien entra como un empleado no ve sus conversaciones: son privadas
  async estado(actor: UsuarioSesion): Promise<EstadoAsistenteDto> {
    return { disponible: !actor.entradoPor && (await this.configuracionService.conexion()) !== null };
  }

  async listar(query: PaginationQueryDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<ConversacionResponseDto>> {
    await this.exigirDisponible(actor);
    const { conversaciones, total } = await this.conversacionesRepository.listar(actor.id, query.limit, query.offset);
    return PaginatedResponseDto.crear(conversaciones.map((c) => ConversacionResponseDto.desde(c)), total, query);
  }

  async obtener(id: string, actor: UsuarioSesion): Promise<ConversacionDetalleResponseDto> {
    await this.exigirDisponible(actor);
    return this.detalle(id, actor);
  }

  //id null = conversacion nueva, que solo se crea si el modelo respondio
  async preguntar(id: string | null, pregunta: string, actor: UsuarioSesion): Promise<ConversacionDetalleResponseDto> {
    const { conexion, instrucciones } = await this.exigirDisponible(actor);
    const previos = id ? (await this.detalle(id, actor)).mensajes : [];
    const preguntadoEn = new Date();

    const { sucursalIds } = actor.alcance;
    const cobertura = actor.rol === ROLES.EMPLEADO ? null : await this.asignacionesService.cobertura((s) => sucursalIds.includes(s.id));
    const cursos = await this.contenidoRepository.cursosDe(actor, cobertura);
    //"¿y cuanto tarda?" solo se entiende con la pregunta anterior
    const anterior = previos.findLast((m) => m.autor === 'USUARIO')?.contenido ?? '';
    const fragmentos = await this.contenidoRepository.buscar(`${pregunta} ${anterior}`, cursos.map((c) => c.id), MAX_FRAGMENTOS);

    //un administrador puede operar varias marcas: solo usa las generales
    const instruccionesMarca = cobertura ? null : await this.contenidoRepository.instruccionesDeMarca(actor.persona.idMarca);
    const lista = await this.cursosEnLista(cursos, actor);
    //en-CA escribe AAAA-MM-DD, como las fechas limite
    const hoy = preguntadoEn.toLocaleDateString('en-CA', { timeZone: this.config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA) });
    const respuesta = await this.consultar(conexion, armarMensajes({ instrucciones, instruccionesMarca, ...lista, hoy, fragmentos, previos, pregunta }));
    const conversacionId = await this.conversacionesRepository.guardar(id, actor.id, pregunta.slice(0, LARGO_TITULO), {
      pregunta,
      preguntadoEn,
      respuesta,
    });
    return this.detalle(conversacionId, actor);
  }

  //el empleado, con el mismo avance que ve en su inicio y los pendientes primero
  private async cursosEnLista(consultables: CursoConsultable[], actor: UsuarioSesion): Promise<{ cursos: CursoEnLista[]; totalCursos: number }> {
    if (actor.rol !== ROLES.EMPLEADO) return { cursos: consultables.slice(0, CURSOS_EN_LISTA), totalCursos: consultables.length };
    const filtros = Object.assign(new QueryMisCursosDto(), { limit: CURSOS_EN_LISTA });
    const { data, meta } = await this.aprendizajeService.misCursos(filtros, actor);
    return { cursos: data, totalCursos: meta.total };
  }

  private async consultar(conexion: ConexionLlm, mensajes: MensajeLlm[]): Promise<string> {
    try {
      const respuesta = (await this.llm.responder(conexion, mensajes, LIMITE_RESPUESTA_MS)).trim();
      if (!respuesta) throw new ErrorLlm('El modelo no escribió nada: quizá el límite de la respuesta es muy bajo.');
      return respuesta;
    } catch (error) {
      if (!(error instanceof ErrorLlm)) throw error;
      if (error.ocupado) {
        throw new ServiceUnavailableException({ message: 'El asistente está ocupado, intenta en un minuto.', code: 'ASISTENTE_OCUPADO' });
      }
      //el motivo es para quien lo configura, no para quien pregunta
      this.logger.warn(error.message);
      throw new ServiceUnavailableException({ message: 'El asistente no pudo responder. Intenta más tarde.', code: 'ASISTENTE_SIN_RESPUESTA' });
    }
  }

  private async detalle(id: string, actor: UsuarioSesion): Promise<ConversacionDetalleResponseDto> {
    const conversacion = await this.conversacionesRepository.buscar(id, actor.id);
    if (!conversacion) throw new NotFoundException({ message: 'Esta conversación no existe.', code: 'CONVERSACION_NO_ENCONTRADA' });
    return ConversacionDetalleResponseDto.conMensajes(conversacion, await this.conversacionesRepository.mensajes(id));
  }

  private async exigirDisponible(actor: UsuarioSesion) {
    if (actor.entradoPor) {
      throw new ForbiddenException({ message: 'Las conversaciones con el asistente son privadas.', code: 'CONVERSACIONES_PRIVADAS' });
    }
    const conexion = await this.configuracionService.conexion();
    if (!conexion) throw new ServiceUnavailableException({ message: 'El asistente no está disponible.', code: 'ASISTENTE_NO_DISPONIBLE' });
    return conexion;
  }
}
