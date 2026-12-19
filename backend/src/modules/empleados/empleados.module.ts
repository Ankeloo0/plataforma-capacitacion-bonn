import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AprendizajeModule } from '../aprendizaje/aprendizaje.module.js';
import { EmpleadosController } from './empleados.controller.js';
import { EmpleadosRepository } from './empleados.repository.js';
import { EmpleadosService } from './empleados.service.js';
import { Empleado } from './entities/empleado.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Empleado]), AprendizajeModule],
  controllers: [EmpleadosController],
  providers: [EmpleadosRepository, EmpleadosService],
})
export class EmpleadosModule {}
