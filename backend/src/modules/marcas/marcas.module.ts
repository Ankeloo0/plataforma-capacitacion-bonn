import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SabModule } from '../sab/sab.module.js';
import { Marca } from './entities/marca.entity.js';
import { MarcasController } from './marcas.controller.js';
import { MarcasRepository } from './marcas.repository.js';
import { MarcasService } from './marcas.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Marca]), SabModule],
  controllers: [MarcasController],
  providers: [MarcasRepository, MarcasService],
})
export class MarcasModule {}
