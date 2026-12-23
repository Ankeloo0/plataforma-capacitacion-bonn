import { Module } from '@nestjs/common';
import { SabModule } from '../sab/sab.module.js';
import { NotificacionesController } from './notificaciones.controller.js';
import { NotificacionesRepository } from './notificaciones.repository.js';
import { NotificacionesService } from './notificaciones.service.js';

//solo importa SAB, que no importa a nadie: lo usan asignaciones, certificados y usuarios sin ciclos
@Module({
  imports: [SabModule],
  controllers: [NotificacionesController],
  providers: [NotificacionesRepository, NotificacionesService],
  exports: [NotificacionesService],
})
export class NotificacionesModule {}
