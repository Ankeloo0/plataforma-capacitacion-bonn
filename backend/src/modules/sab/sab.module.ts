import { Module } from '@nestjs/common';
import { SabRepository } from './sab.repository.js';
import { SabService } from './sab.service.js';

@Module({
  providers: [SabService, SabRepository],
  exports: [SabService, SabRepository],
})
export class SabModule {}
