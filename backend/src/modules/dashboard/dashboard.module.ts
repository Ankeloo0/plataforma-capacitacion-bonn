import { Module } from '@nestjs/common';
import { DashboardController } from './dashboard.controller.js';
import { DashboardRepository } from './dashboard.repository.js';
import { DashboardService } from './dashboard.service.js';
import { ListasRepository } from './listas.repository.js';

//solo lee: no depende de otros modulos
@Module({
  controllers: [DashboardController],
  providers: [DashboardRepository, ListasRepository, DashboardService],
})
export class DashboardModule {}
