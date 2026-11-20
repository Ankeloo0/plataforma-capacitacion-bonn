import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import {
  type AsignacionNueva,
  AsignacionesRepository,
  type CursoDelEmpleado,
  type EmpleadoAsignado,
  type EmpleadoConOtroPlazo,
  type FiltroAsignaciones,
  type FiltroCursosDelEmpleado,
} from './asignaciones.repository.js';

//quien recibe un curso lo deciden sus destinos (v_cursos_asignados); aqui solo se guarda desde
//cuando lo tiene cada empleado y hasta cuando debe completarlo (cursos_asignaciones).
@Injectable()
export class AsignacionesService {
  private readonly logger = new Logger(AsignacionesService.name);
  private readonly zonaHoraria: string;

  constructor(
    private readonly asignacionesRepository: AsignacionesRepository,
    private readonly notificacionesService: NotificacionesService,
    @InjectDataSource() private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
  }

  //se llama en la transaccion de cada cambio que altera a quien llega un curso.
  //devuelve a quienes lo reciben por primera vez, que reciben su aviso en la misma transaccion
  async sincronizar(filtro: FiltroAsignaciones, manager: EntityManager): Promise<AsignacionNueva[]> {
    const nuevas = await this.asignacionesRepository.sincronizar(filtro, this.zonaHoraria, manager);
    await this.notificacionesService.cursosAsignados(nuevas, manager);
    return nuevas;
  }

  //red de seguridad por si algun cambio no la llamo
  @Cron('30 3 * * *', { name: 'sincronizar-asignaciones' })
  async sincronizarTodo(): Promise<void> {
    const nuevas = await this.dataSource.transaction((manager) => this.sincronizar({}, manager));
    if (nuevas.length) this.logger.log(`Asignaciones: ${nuevas.length} empleados recibieron cursos sin fecha`);
  }

  conOtroPlazo(destinoId: string, manager: EntityManager): Promise<EmpleadoConOtroPlazo[]> {
    return this.asignacionesRepository.conOtroPlazo(destinoId, this.zonaHoraria, manager);
  }

  conCursoPorDestinos(destinoIds: string[], manager: EntityManager): Promise<string[]> {
    return this.asignacionesRepository.conCursoPorDestinos(destinoIds, manager);
  }

  cambiarPlazo(cursoId: string, empleadoIds: string[], dias: number, manager: EntityManager): Promise<void> {
    return this.asignacionesRepository.cambiarPlazo(cursoId, empleadoIds, dias, this.zonaHoraria, manager);
  }

  hoyMas(dias: number): Promise<string> {
    return this.asignacionesRepository.hoyMas(dias, this.zonaHoraria);
  }

  listarAsignados(
    cursoId: string,
    filtros: { search?: string; offset: number; limit: number },
    alcance: Alcance,
  ): Promise<{ asignados: EmpleadoAsignado[]; total: number }> {
    return this.asignacionesRepository.listarAsignados(cursoId, filtros, alcance);
  }

  //la unica forma de saber que cursos recibe un empleado: la vista
  cursosDeEmpleado(usuarioId: string, filtros: FiltroCursosDelEmpleado): Promise<{ cursos: CursoDelEmpleado[]; total: number }> {
    return this.asignacionesRepository.cursosDeEmpleado(usuarioId, filtros, this.zonaHoraria);
  }

  empleadoTieneCurso(usuarioId: string, cursoId: string): Promise<boolean> {
    return this.asignacionesRepository.empleadoTieneCurso(usuarioId, cursoId);
  }

  cursosQueRecibe(empleadoId: string, cursoIds: string[]): Promise<string[]> {
    return this.asignacionesRepository.cursosQueRecibe(empleadoId, cursoIds);
  }

  llegaASucursales(cursoId: string, sucursalIds: string[]): Promise<boolean> {
    return this.asignacionesRepository.llegaASucursales(cursoId, sucursalIds);
  }
}
