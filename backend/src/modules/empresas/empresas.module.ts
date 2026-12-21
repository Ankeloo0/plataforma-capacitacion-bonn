import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArchivosModule } from '../archivos/archivos.module.js';
import { SabModule } from '../sab/sab.module.js';
import { EmpresasController } from './empresas.controller.js';
import { EmpresasRepository } from './empresas.repository.js';
import { EmpresasService } from './empresas.service.js';
import { Empresa } from './entities/empresa.entity.js';

@Module({
  imports: [TypeOrmModule.forFeature([Empresa]), ArchivosModule, SabModule],
  controllers: [EmpresasController],
  providers: [EmpresasRepository, EmpresasService],
})
export class EmpresasModule {}
