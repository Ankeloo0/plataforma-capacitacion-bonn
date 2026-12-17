import { Module } from '@nestjs/common';
import { SabService } from './sab.service.js';

@Module({
  providers: [SabService],
  exports: [SabService],
})
export class SabModule {}
