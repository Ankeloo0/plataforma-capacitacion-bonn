import { Module } from '@nestjs/common';
import { ArchivosModule } from '../archivos/archivos.module.js';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { CertificadoPdfService } from './certificado-pdf.service.js';
import { CertificadosController } from './certificados.controller.js';
import { CertificadosRepository } from './certificados.repository.js';
import { CertificadosService } from './certificados.service.js';

@Module({
  imports: [ArchivosModule, NotificacionesModule],
  controllers: [CertificadosController],
  providers: [CertificadosRepository, CertificadosService, CertificadoPdfService],
  exports: [CertificadosService],
})
export class CertificadosModule {}
