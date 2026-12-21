import { Module } from '@nestjs/common';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { SabModule } from '../sab/sab.module.js';
import { UsuariosModule } from '../usuarios/usuarios.module.js';
import { ReporteExcelService } from './reporte-excel.service.js';
import { ReportePdfService } from './reporte-pdf.service.js';
import { ReportesController } from './reportes.controller.js';
import { ReportesRepository } from './reportes.repository.js';
import { ReportesService } from './reportes.service.js';

@Module({
  imports: [DashboardModule, SabModule, UsuariosModule],
  controllers: [ReportesController],
  providers: [ReportesRepository, ReportesService, ReportePdfService, ReporteExcelService],
})
export class ReportesModule {}
