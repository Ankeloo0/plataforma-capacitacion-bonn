import { Module } from '@nestjs/common';
import { SabModule } from '../sab/sab.module.js';
import { HealthController } from './health.controller.js';
import { HealthService } from './health.service.js';

@Module({
  imports: [SabModule],
  controllers: [HealthController],
  providers: [HealthService],
})
export class HealthModule {}
