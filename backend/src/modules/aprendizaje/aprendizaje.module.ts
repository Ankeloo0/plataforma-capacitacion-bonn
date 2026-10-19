import { Module } from '@nestjs/common';
import { AsignacionesModule } from '../asignaciones/asignaciones.module.js';
import { CursosModule } from '../cursos/cursos.module.js';
import { AprendizajeController } from './aprendizaje.controller.js';
import { AprendizajeService } from './aprendizaje.service.js';

@Module({
  imports: [AsignacionesModule, CursosModule],
  controllers: [AprendizajeController],
  providers: [AprendizajeService],
})
export class AprendizajeModule {}
