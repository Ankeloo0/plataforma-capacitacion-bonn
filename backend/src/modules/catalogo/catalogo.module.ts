import { Module } from '@nestjs/common';
import { SabModule } from '../sab/sab.module.js';
import { CatalogoController } from './catalogo.controller.js';

@Module({ imports: [SabModule], controllers: [CatalogoController] })
export class CatalogoModule {}
