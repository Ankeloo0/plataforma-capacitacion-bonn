import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { Empresa } from './entities/empresa.entity.js';

export interface EditorEmpresa {
  sabEmpresaId: number;
  editorSabId: number;
}

@Injectable()
export class EmpresasRepository {
  constructor(@InjectRepository(Empresa) private readonly repo: Repository<Empresa>) {}

  listar(): Promise<Empresa[]> {
    return this.repo.find();
  }

  //quien hizo el ultimo cambio en cada una
  editores(): Promise<EditorEmpresa[]> {
    return this.repo.query(
      `SELECT e.sab_empresa_id AS "sabEmpresaId", u.sab_usuario_id AS "editorSabId"
       FROM empresas e JOIN usuarios u ON u.id = coalesce(e.actualizado_por, e.creado_por)`,
    );
  }

  buscar(sabEmpresaId: number): Promise<Empresa | null> {
    return this.repo.findOneBy({ sabEmpresaId });
  }

  nueva(datos: Pick<Empresa, 'sabEmpresaId' | 'prefijoFolio' | 'creadoPor'>): Empresa {
    return this.repo.create({ ...datos, logoArchivoId: null, firmaArchivoId: null });
  }

  guardar(empresa: Empresa): Promise<Empresa> {
    return this.repo.save(empresa);
  }
}
