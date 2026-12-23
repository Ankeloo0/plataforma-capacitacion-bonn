import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, type Repository } from 'typeorm';
import { Usuario } from './entities/usuario.entity.js';

@Injectable()
export class UsuariosRepository {
  constructor(@InjectRepository(Usuario) private readonly repo: Repository<Usuario>) {}

  buscarPorId(id: string): Promise<Usuario | null> {
    return this.repo.findOneBy({ id });
  }

  buscarPorSabId(sabUsuarioId: number): Promise<Usuario | null> {
    return this.repo.findOneBy({ sabUsuarioId });
  }

  buscarPorSabIds(sabUsuarioIds: number[]): Promise<Usuario[]> {
    return this.repo.findBy({ sabUsuarioId: In(sabUsuarioIds) });
  }

  buscarSuperusuario(): Promise<Usuario | null> {
    return this.repo.findOneBy({ esSuperusuario: true });
  }

  //la fila de una persona de SAB, que se crea la primera vez que hace falta
  async asegurar(sabUsuarioId: number): Promise<Usuario> {
    await this.repo.query(`INSERT INTO usuarios (sab_usuario_id) VALUES ($1) ON CONFLICT (sab_usuario_id) DO NOTHING`, [sabUsuarioId]);
    return this.repo.findOneByOrFail({ sabUsuarioId });
  }

  guardar(usuario: Usuario): Promise<Usuario> {
    return this.repo.save(usuario);
  }

  //los contadores del login no son una edicion, no tocan actualizado_en ni actualizado_por.
  //Al llegar al limite se pone el bloqueo y el contador regresa a cero
  async registrarIntentoFallido(id: string, maxIntentos: number, minutosBloqueo: number): Promise<void> {
    await this.repo.query(
      `UPDATE usuarios SET
         intentos_fallidos = CASE WHEN intentos_fallidos + 1 >= $2 THEN 0 ELSE intentos_fallidos + 1 END,
         bloqueado_hasta = CASE WHEN intentos_fallidos + 1 >= $2
                                THEN now() + make_interval(mins => $3) ELSE bloqueado_hasta END
       WHERE id = $1`,
      [id, maxIntentos, minutosBloqueo],
    );
  }

  //sin fila nunca ha entrado: no tiene sesiones que cerrar
  async cerrarSesiones(sabUsuarioId: number, actorId: string): Promise<void> {
    await this.repo.query(
      `UPDATE usuarios SET version_token = version_token + 1, actualizado_por = $2, actualizado_en = now() WHERE sab_usuario_id = $1`,
      [sabUsuarioId, actorId],
    );
  }

  async registrarAccesoExitoso(id: string): Promise<void> {
    await this.repo.query(
      `UPDATE usuarios SET intentos_fallidos = 0, bloqueado_hasta = NULL, ultimo_acceso_en = now() WHERE id = $1`,
      [id],
    );
  }
}
