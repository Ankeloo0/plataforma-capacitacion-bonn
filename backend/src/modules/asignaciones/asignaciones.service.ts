import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource, EntityManager } from 'typeorm';
import { ZONA_HORARIA_PREDETERMINADA } from '../../config/zona-horaria.js';
import { NotificacionesService } from '../notificaciones/notificaciones.service.js';
import { type PersonaSab, SabRepository, type SucursalSab } from '../sab/sab.repository.js';
import {
  type AsignacionNueva,
  AsignacionesRepository,
  type CursoDelEmpleado,
  type EmpleadoConOtroPlazo,
  type FiltroCursosDelEmpleado,
  type PersonaAsignada,
} from './asignaciones.repository.js';
import type { Cobertura } from './personas.sql.js';

//quien recibe un curso lo deciden sus destinos y los datos de la persona en SAB; aqui solo se guarda desde
//cuando lo tiene cada quien y hasta cuando debe completarlo (cursos_asignaciones).
@Injectable()
export class AsignacionesService {
  private readonly logger = new Logger(AsignacionesService.name);
  private readonly zonaHoraria: string;
  private readonly diasAntesDeVencer: number;

  constructor(
    private readonly asignacionesRepository: AsignacionesRepository,
    private readonly notificacionesService: NotificacionesService,
    private readonly sab: SabRepository,
    @InjectDataSource() private readonly dataSource: DataSource,
    config: ConfigService,
  ) {
    this.zonaHoraria = config.get<string>('zonaHoraria', ZONA_HORARIA_PREDETERMINADA);
    //la misma ventana que el aviso de curso por vencer
    this.diasAntesDeVencer = config.get<number>('notificaciones.diasAntesDeVencer', 7);
  }

  //todas las vigentes. Se leen antes de abrir la transaccion, para no dejarla esperando a SAB
  personasVigentes(): Promise<PersonaSab[]> {
    return this.sab.personasVigentes({ sinLimite: true, sucursalIds: [] });
  }

  //se llama en la transaccion de cada cambio que altera a quien llega un curso; sin cursoId revisa todos.
  //devuelve a quienes lo reciben por primera vez, que reciben su aviso en la misma transaccion
  async sincronizar(personas: PersonaSab[], cursoId: string | null, manager: EntityManager): Promise<AsignacionNueva[]> {
    const nuevas = await this.asignacionesRepository.sincronizar(personas, cursoId, this.zonaHoraria, manager);
    await this.notificacionesService.cursosAsignados(nuevas, manager);
    return nuevas;
  }

  //registra a las personas nuevas y ajusta los cursos de quien cambio de puesto o sucursal en SAB
  @Cron('30 3 * * *', { name: 'sincronizar-asignaciones' })
  async sincronizarTodo(): Promise<void> {
    const personas = await this.personasVigentes();
    if (personas.length === 0) {
      this.logger.warn('SAB no devolvió personas: las asignaciones se quedan como están');
      return;
    }
    const nuevas = await this.dataSource.transaction((manager) => this.sincronizar(personas, null, manager));
    if (nuevas.length) this.logger.log(`Asignaciones nuevas: ${nuevas.length}`);
  }

  conOtroPlazo(personas: PersonaSab[], destinoId: string, manager: EntityManager): Promise<EmpleadoConOtroPlazo[]> {
    return this.asignacionesRepository.conOtroPlazo(personas, destinoId, this.zonaHoraria, manager);
  }

  conCursoPorDestinos(personas: PersonaSab[], destinoIds: string[], manager: EntityManager): Promise<string[]> {
    return this.asignacionesRepository.conCursoPorDestinos(personas, destinoIds, manager);
  }

  cambiarPlazo(cursoId: string, empleadoIds: string[], dias: number, manager: EntityManager): Promise<void> {
    return this.asignacionesRepository.cambiarPlazo(cursoId, empleadoIds, dias, this.zonaHoraria, manager);
  }

  contar(cursoId: string, manager: EntityManager): Promise<number> {
    return this.asignacionesRepository.contar(cursoId, manager);
  }

  hoyMas(dias: number): Promise<string> {
    return this.asignacionesRepository.hoyMas(dias, this.zonaHoraria);
  }

  listarAsignados(
    personas: PersonaSab[],
    cursoId: string,
    filtros: { offset: number; limit: number },
  ): Promise<{ asignados: PersonaAsignada[]; total: number }> {
    return this.asignacionesRepository.listarAsignados(personas, cursoId, filtros);
  }

  cursosDeEmpleado(persona: PersonaSab, filtros: FiltroCursosDelEmpleado): Promise<{ cursos: CursoDelEmpleado[]; total: number }> {
    return this.asignacionesRepository.cursosDeEmpleado(persona, filtros, this.zonaHoraria, this.diasAntesDeVencer);
  }

  async recibeCurso(persona: PersonaSab, cursoId: string): Promise<boolean> {
    return (await this.cursosQueRecibe(persona, [cursoId])).length > 0;
  }

  cursosQueRecibe(persona: PersonaSab, cursoIds: string[]): Promise<string[]> {
    return this.asignacionesRepository.cursosQueRecibe(persona, cursoIds);
  }

  //para saber si un destino llega a esas sucursales
  async cobertura(incluye: (sucursal: SucursalSab) => boolean): Promise<Cobertura> {
    const sucursales = (await this.sab.listarSucursales()).filter(incluye);
    const sucursalIds = sucursales.map((s) => s.id);
    return {
      sucursalIds,
      empresaIds: [...new Set(sucursales.map((s) => s.idEmpresa))],
      marcaIds: [...new Set(sucursales.map((s) => s.idMarca))],
      sabUsuarioIds: await this.sab.idsDeSucursales(sucursalIds),
    };
  }

  async llegaASucursales(cursoId: string, sucursalIds: number[]): Promise<boolean> {
    return this.asignacionesRepository.llegaA(cursoId, await this.cobertura((s) => sucursalIds.includes(s.id)));
  }
}
