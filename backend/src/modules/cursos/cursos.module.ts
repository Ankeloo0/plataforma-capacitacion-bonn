import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArchivosModule } from '../archivos/archivos.module.js';
import { AsignacionesModule } from '../asignaciones/asignaciones.module.js';
import { SabModule } from '../sab/sab.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { CursosAccesoService } from './cursos-acceso.service.js';
import { CursosController } from './cursos.controller.js';
import { CursosRepository } from './cursos.repository.js';
import { CursosService } from './cursos.service.js';
import { DestinosController } from './destinos.controller.js';
import { DestinosRepository } from './destinos.repository.js';
import { DestinosService } from './destinos.service.js';
import { CursoDestino } from './entities/curso-destino.entity.js';
import { Curso } from './entities/curso.entity.js';
import { MaterialImagen } from './entities/material-imagen.entity.js';
import { Material } from './entities/material.entity.js';
import { Tema } from './entities/tema.entity.js';
import { MaterialesController } from './materiales.controller.js';
import { MaterialesRepository } from './materiales.repository.js';
import { MaterialesService } from './materiales.service.js';
import { TemasController } from './temas.controller.js';
import { TemasRepository } from './temas.repository.js';
import { TemasService } from './temas.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([Curso, Tema, Material, MaterialImagen, CursoDestino]),
    ArchivosModule,
    SabModule,
    UsuariosModule,
    AsignacionesModule,
  ],
  controllers: [CursosController, TemasController, MaterialesController, DestinosController],
  providers: [
    CursosRepository,
    CursosAccesoService,
    CursosService,
    TemasRepository,
    TemasService,
    MaterialesRepository,
    MaterialesService,
    DestinosRepository,
    DestinosService,
  ],
  //el empleado ve el contenido de sus cursos; las evaluaciones se editan con su curso
  exports: [CursosService, TemasService],
})
export class CursosModule {}
