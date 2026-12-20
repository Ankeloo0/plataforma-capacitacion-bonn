import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AprendizajeModule } from '../aprendizaje/aprendizaje.module.js';
import { CertificadosModule } from '../certificados/certificados.module.js';
import { CursosModule } from '../cursos/cursos.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { Evaluacion } from './entities/evaluacion.entity.js';
import { Opcion } from './entities/opcion.entity.js';
import { Pregunta } from './entities/pregunta.entity.js';
import { EvaluacionesController } from './evaluaciones.controller.js';
import { EvaluacionesRepository } from './evaluaciones.repository.js';
import { EvaluacionesService } from './evaluaciones.service.js';
import { IntentosAdicionalesController, IntentosController } from './intentos.controller.js';
import { IntentosRepository } from './intentos.repository.js';
import { IntentosService } from './intentos.service.js';
import { PreguntasController } from './preguntas.controller.js';
import { PreguntasRepository } from './preguntas.repository.js';
import { PreguntasService } from './preguntas.service.js';

//cursos no importa este modulo: al publicar revisa las evaluaciones con su propio SQL, asi no hay ciclo
@Module({
  imports: [TypeOrmModule.forFeature([Evaluacion, Pregunta, Opcion]), CursosModule, AprendizajeModule, CertificadosModule, UsuariosModule],
  controllers: [EvaluacionesController, PreguntasController, IntentosController, IntentosAdicionalesController],
  providers: [EvaluacionesRepository, EvaluacionesService, PreguntasRepository, PreguntasService, IntentosRepository, IntentosService],
})
export class EvaluacionesModule {}
