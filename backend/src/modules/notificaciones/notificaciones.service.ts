import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { EntityManager } from 'typeorm';
import { PaginatedResponseDto } from '../../common/dto/paginated-response.dto.js';
import type { PaginationQueryDto } from '../../common/dto/pagination-query.dto.js';
import type { UsuarioSesion } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { SabRepository } from '../sab/sab.repository.js';
import { NotificacionResponseDto } from './dto/notificacion.dto.js';
import { NotificacionesRepository } from './notificaciones.repository.js';

//solo depende de SAB: lo llaman los que generan un aviso.
//los avisos de cursos y certificados se crean en la transaccion del cambio: si falla, no queda un aviso falso
@Injectable()
export class NotificacionesService {
  private readonly logger = new Logger(NotificacionesService.name);
  private readonly zonaHoraria: string;
  private readonly diasAntesDeVencer: number;

  constructor(
    private readonly notificacionesRepository: NotificacionesRepository,
    private readonly sab: SabRepository,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    this.diasAntesDeVencer = config.get<number>('notificaciones.diasAntesDeVencer', 7);
  }

  async cursosAsignados(asignaciones: { empleadoId: string; cursoId: string }[], manager: EntityManager): Promise<void> {
    if (!asignaciones.length) return;
    await this.notificacionesRepository.cursosAsignados(
      asignaciones.map((a) => a.empleadoId),
      asignaciones.map((a) => a.cursoId),
      manager,
    );
  }

  certificadoEmitido(empleadoId: string, cursoId: string, folio: string, manager: EntityManager): Promise<void> {
    return this.notificacionesRepository.certificadoEmitido(empleadoId, cursoId, folio, manager);
  }

  @Cron('0 7 * * *', { name: 'avisos-por-vencer' })
  async avisarPorVencer(): Promise<void> {
    const vigentes = await this.sab.personasVigentes({ sinLimite: true, sucursalIds: [] });
    const creados = await this.notificacionesRepository.porVencer(
      vigentes.map((p) => p.idUsuario),
      this.diasAntesDeVencer,
      this.zonaHoraria,
    );
    if (creados) this.logger.log(`Avisos por vencer: ${creados}`);
  }

  async listar(query: PaginationQueryDto, actor: UsuarioSesion): Promise<PaginatedResponseDto<NotificacionResponseDto>> {
    const { notificaciones, total } = await this.notificacionesRepository.listar(actor.id, { offset: query.offset, limit: query.limit });
    return PaginatedResponseDto.crear(notificaciones.map((n) => NotificacionResponseDto.desde(n)), total, query);
  }

  noLeidas(actor: UsuarioSesion): Promise<number> {
    return this.notificacionesRepository.noLeidas(actor.id);
  }

  //404 tambien si es de otro usuario, para no revelar que existe
  async leer(id: string, actor: UsuarioSesion): Promise<void> {
    if (!(await this.notificacionesRepository.leer(id, actor.id))) {
      throw new NotFoundException({ message: 'El aviso no existe.', code: 'NOTIFICACION_NO_ENCONTRADA' });
    }
  }

  leerTodas(actor: UsuarioSesion): Promise<void> {
    return this.notificacionesRepository.leerTodas(actor.id);
  }
}
