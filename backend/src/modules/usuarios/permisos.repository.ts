import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import type { Permiso } from '../../common/constants/permisos.js';
import { UsuarioPermiso } from './entities/usuario-permiso.entity.js';

@Injectable()
export class PermisosRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async permisosDe(usuarioId: string): Promise<Permiso[]> {
    const filas = await this.dataSource.getRepository(UsuarioPermiso).find({ where: { usuarioId }, select: { permiso: true } });
    return filas.map((f) => f.permiso);
  }

  //la pantalla manda la lista completa: en una transaccion se borra lo anterior y se inserta lo nuevo
  async reemplazar(usuarioId: string, permisos: Permiso[], actorId: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(UsuarioPermiso, { usuarioId });
      if (permisos.length > 0) {
        await manager.insert(
          UsuarioPermiso,
          permisos.map((permiso) => ({ usuarioId, permiso, creadoPor: actorId })),
        );
      }
      await manager.query(`UPDATE usuarios SET actualizado_por = $2, actualizado_en = now() WHERE id = $1`, [usuarioId, actorId]);
    });
  }

  //a quien no esta en la lista le quita los permisos, menos los que conserva cualquiera
  async quitarSalvoA(sabUsuarioIds: number[], conservan?: Permiso[]): Promise<number> {
    const [, borradas]: [unknown[], number] = await this.dataSource.query(
      `DELETE FROM usuarios_permisos up USING usuarios u
       WHERE u.id = up.usuario_id AND NOT u.sab_usuario_id = ANY($1) AND ($2::text[] IS NULL OR NOT up.permiso = ANY($2))`,
      [sabUsuarioIds, conservan ?? null],
    );
    return borradas;
  }
}
