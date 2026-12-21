import { Module } from '@nestjs/common';
import { AprendizajeModule } from '../aprendizaje/aprendizaje.module.js';
import { SabModule } from '../sab/sab.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { EmpleadosController } from './empleados.controller.js';
import { EmpleadosService } from './empleados.service.js';

@Module({
  imports: [AprendizajeModule, SabModule, UsuariosModule],
  controllers: [EmpleadosController],
  providers: [EmpleadosService],
})
export class EmpleadosModule {}
