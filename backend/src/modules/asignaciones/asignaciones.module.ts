import { Module } from '@nestjs/common';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { SabModule } from '../sab/sab.module.js';
import { AsignacionesRepository } from './asignaciones.repository.js';
import { AsignacionesService } from './asignaciones.service.js';

//solo importa notificaciones y sab: lo usan cursos, archivos y aprendizaje sin ciclos
@Module({
  imports: [NotificacionesModule, SabModule],
  providers: [AsignacionesRepository, AsignacionesService],
  exports: [AsignacionesService],
})
export class AsignacionesModule {}
