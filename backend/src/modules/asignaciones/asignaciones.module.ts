import { Module } from '@nestjs/common';
import { AsignacionesRepository } from './asignaciones.repository.js';
import { AsignacionesService } from './asignaciones.service.js';

//no importa otros modulos: lo usan cursos, empleados, usuarios, empresas y catalogo sin ciclos
@Module({
  providers: [AsignacionesRepository, AsignacionesService],
  exports: [AsignacionesService],
})
export class AsignacionesModule {}
