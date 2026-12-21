import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Marca } from './entities/marca.entity.js';

export interface EditorMarca {
  sabMarcaId: number;
  editorSabId: number;
}

@Injectable()
export class MarcasRepository {
  constructor(@InjectRepository(Marca) private readonly repo: Repository<Marca>) {}

  listar(): Promise<Marca[]> {
    return this.repo.find();
  }

  //quien hizo el ultimo cambio en cada una
  editores(): Promise<EditorMarca[]> {
    return this.repo.query(
      `SELECT m.sab_marca_id AS "sabMarcaId", u.sab_usuario_id AS "editorSabId"
       FROM marcas m JOIN usuarios u ON u.id = coalesce(m.actualizado_por, m.creado_por)`,
    );
  }

  buscar(sabMarcaId: number): Promise<Marca | null> {
    return this.repo.findOneBy({ sabMarcaId });
  }

  nueva(datos: Pick<Marca, 'sabMarcaId' | 'creadoPor'>): Marca {
    return this.repo.create(datos);
  }

  guardar(marca: Marca): Promise<Marca> {
    return this.repo.save(marca);
  }
}
