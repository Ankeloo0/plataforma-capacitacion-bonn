import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { ConfiguracionAsistente } from './entities/configuracion-asistente.entity.js';

@Injectable()
export class ConfiguracionAsistenteRepository {
  constructor(@InjectRepository(ConfiguracionAsistente) private readonly repositorio: Repository<ConfiguracionAsistente>) {}

  obtener(): Promise<ConfiguracionAsistente> {
    return this.repositorio.findOneByOrFail({ id: 1 });
  }

  guardar(configuracion: ConfiguracionAsistente): Promise<ConfiguracionAsistente> {
    return this.repositorio.save(configuracion);
  }
}
