import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArchivosModule } from '../archivos/archivos.module.js';
import { SabModule } from '../sab/sab.module.js';
import { AlcanceService } from './alcance.service.js';
import { Usuario } from './entities/usuario.entity.js';
import { PerfilController } from './perfil.controller.js';
import { UsuariosController } from './usuarios.controller.js';
import { UsuariosRepository } from './usuarios.repository.js';
import { UsuariosService } from './usuarios.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Usuario]), ArchivosModule, SabModule],
  controllers: [PerfilController, UsuariosController],
  providers: [UsuariosRepository, UsuariosService, AlcanceService],
  exports: [UsuariosService, AlcanceService],
})
export class UsuariosModule {}
