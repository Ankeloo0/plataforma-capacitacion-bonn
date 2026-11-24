import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller.js';
import { DashboardRepository } from './dashboard.repository.js';
import { DashboardService } from './dashboard.service.js';
import { DesgloseRepository } from './desglose.repository.js';
import { ListasRepository } from './listas.repository.js';

//solo lee: no depende de otros modulos. los reportes usan sus consultas
@Module({
  controllers: [DashboardController],
  providers: [DashboardRepository, ListasRepository, DesgloseRepository, DashboardService],
  exports: [DashboardService],
})
export class DashboardModule {}
