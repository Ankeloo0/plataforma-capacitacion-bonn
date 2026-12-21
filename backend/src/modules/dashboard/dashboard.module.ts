import { Module } from '@nestjs/common';
import { SabModule } from '../sab/sab.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardRepository } from './dashboard.repository.js';
import { DashboardService } from './dashboard.service.js';
import { DesgloseRepository } from './desglose.repository.js';
import { ListasRepository } from './listas.repository.js';

//solo lee: las personas de SAB y lo demas de la base. Los reportes usan sus consultas
@Module({
  imports: [SabModule],
  controllers: [DashboardController],
  providers: [DashboardRepository, ListasRepository, DesgloseRepository, DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
