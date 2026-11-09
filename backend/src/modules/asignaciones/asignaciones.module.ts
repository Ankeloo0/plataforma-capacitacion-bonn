import { Module } from '@nestjs/common';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { AsignacionesRepository } from './asignaciones.repository.js';
import { AsignacionesService } from './asignaciones.service.js';

//solo importa notificaciones: lo usan cursos, empleados, usuarios, empresas y catalogo sin ciclos
@Module({
  imports: [NotificacionesModule],
  providers: [AsignacionesRepository, AsignacionesService],
  exports: [AsignacionesService],
})
export class AsignacionesModule {}
