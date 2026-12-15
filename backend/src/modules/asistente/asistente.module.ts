import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CryptoService } from '../../common/security/crypto.service.js';
import { AsistenteController } from './asistente.controller.js';
import { ConfiguracionAsistenteController } from './configuracion-asistente.controller.js';
import { ConfiguracionAsistenteRepository } from './configuracion-asistente.repository.js';
import { ConfiguracionAsistenteService } from './configuracion-asistente.service.js';
import { ConfiguracionAsistente } from './entities/configuracion-asistente.entity.js';
import { LlmService } from './llm.service.js';

//ningun otro modulo depende de este: se puede quitar de app.module sin romper nada
@Module({
  imports: [TypeOrmModule.forFeature([ConfiguracionAsistente])],
  controllers: [AsistenteController, ConfiguracionAsistenteController],
  providers: [CryptoService, ConfiguracionAsistenteRepository, ConfiguracionAsistenteService, LlmService],
})
export class AsistenteModule {}
