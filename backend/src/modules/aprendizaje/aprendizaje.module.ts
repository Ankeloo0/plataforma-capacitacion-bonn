import { Module } from '@nestjs/common';
import { AsignacionesModule } from '../asignaciones/asignaciones.module.js';
import { CursosModule } from '../cursos/cursos.module.js';
import { AprendizajeController } from './aprendizaje.controller.js';
import { AprendizajeRepository } from './aprendizaje.repository.js';
import { AprendizajeService } from './aprendizaje.service.js';

@Module({
  imports: [AsignacionesModule, CursosModule],
  controllers: [AprendizajeController],
  providers: [AprendizajeRepository, AprendizajeService],
  exports: [AprendizajeService],
})
export class AprendizajeModule {}
