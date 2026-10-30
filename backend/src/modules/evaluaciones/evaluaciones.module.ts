import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CursosModule } from '../cursos/cursos.module.js';
import { Evaluacion } from './entities/evaluacion.entity.js';
import { Opcion } from './entities/opcion.entity.js';
import { Pregunta } from './entities/pregunta.entity.js';
import { EvaluacionesController } from './evaluaciones.controller.js';
import { EvaluacionesRepository } from './evaluaciones.repository.js';
import { EvaluacionesService } from './evaluaciones.service.js';
import { PreguntasController } from './preguntas.controller.js';
import { PreguntasRepository } from './preguntas.repository.js';
import { PreguntasService } from './preguntas.service.js';

//cursos no importa este modulo: al publicar revisa las evaluaciones con su propio SQL, asi no hay ciclo
@Module({
  imports: [TypeOrmModule.forFeature([Evaluacion, Pregunta, Opcion]), CursosModule],
  controllers: [EvaluacionesController, PreguntasController],
  providers: [EvaluacionesRepository, EvaluacionesService, PreguntasRepository, PreguntasService],
})
export class EvaluacionesModule {}
