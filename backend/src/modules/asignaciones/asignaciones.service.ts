import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import type { EntityManager } from 'typeorm';
import type { Alcance } from '../../common/interfaces/usuario-sesion.interface.js';
import {
  type AsignacionNueva,
  AsignacionesRepository,
  type EmpleadoAsignado,
  type FiltroAsignaciones,
} from './asignaciones.repository.js';

// Quien recibe un curso lo deciden sus destinos (v_cursos_asignados); aqui solo se guarda desde
// cuando lo tiene cada empleado y hasta cuando debe completarlo (cursos_asignaciones).
@Injectable()
export class AsignacionesService {
  private readonly logger = new Logger(AsignacionesService.name);
  private readonly zonaHoraria: string;

  constructor(
    private readonly asignacionesRepository: AsignacionesRepository,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', 'America/Mexico_City');
  }

  // Se llama en la transaccion de cada cambio que altera a quien llega un curso.
  // Devuelve a quienes lo reciben por primera vez.
  sincronizar(filtro: FiltroAsignaciones, manager?: EntityManager): Promise<AsignacionNueva[]> {
    return this.asignacionesRepository.sincronizar(filtro, this.zonaHoraria, manager);
  }

  //por si algun cambio no la llamo
  @Cron('30 3 * * *', { name: 'sincronizar-asignaciones' })
  async sincronizarTodo(): Promise<void> {
    const nuevas = await this.sincronizar({});
    if (nuevas.length) this.logger.log(`Asignaciones: ${nuevas.length} empleados recibieron cursos sin fecha`);
  }

  listarAsignados(
    cursoId: string,
    filtros: { search?: string; offset: number; limit: number },
    alcance: Alcance,
  ): Promise<{ asignados: EmpleadoAsignado[]; total: number }> {
    return this.asignacionesRepository.listarAsignados(cursoId, filtros, alcance);
  }
}
