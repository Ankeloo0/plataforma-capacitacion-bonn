import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArchivosModule } from '../archivos/archivos.module.js';
import { SabModule } from '../sab/sab.module.js';
import { AlcanceService } from './alcance.service.js';
import { UsuarioPermiso } from './entities/usuario-permiso.entity.js';
import { Usuario } from './entities/usuario.entity.js';
import { PerfilController } from './perfil.controller.js';
import { PermisosController } from './permisos.controller.js';
import { PermisosRepository } from './permisos.repository.js';
import { PermisosService } from './permisos.service.js';
import { UsuariosController } from './usuarios.controller.js';
import { UsuariosRepository } from './usuarios.repository.js';
import { UsuariosService } from './usuarios.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Usuario, UsuarioPermiso]), ArchivosModule, SabModule],
  controllers: [PerfilController, PermisosController, UsuariosController],
  providers: [UsuariosRepository, UsuariosService, PermisosRepository, PermisosService, AlcanceService],
  exports: [UsuariosService, AlcanceService],
})
export class UsuariosModule {}
