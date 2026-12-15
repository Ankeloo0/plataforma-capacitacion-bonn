import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';

export interface Conversacion {
  id: string;
  titulo: string;
  actualizadoEn: Date;
}

export interface Mensaje {
  id: string;
  autor: 'USUARIO' | 'ASISTENTE';
  contenido: string;
  creadoEn: Date;
}

export interface Intercambio {
  pregunta: string;
  preguntadoEn: Date;
  respuesta: string;
}

const COLUMNAS = `id, coalesce(titulo, 'Conversación') AS titulo, actualizado_en AS "actualizadoEn"`;

//listar y buscar llevan el usuario: cada quien ve solo sus conversaciones.
//mensajes y guardar reciben un id que ya paso por buscar
@Injectable()
export class ConversacionesRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async listar(usuarioId: string, limite: number, desde: number): Promise<{ conversaciones: Conversacion[]; total: number }> {
    const conversaciones: Conversacion[] = await this.dataSource.query(
      `SELECT ${COLUMNAS} FROM asistente_conversaciones WHERE usuario_id = $1 ORDER BY actualizado_en DESC, id LIMIT $2 OFFSET $3`,
      [usuarioId, limite, desde],
    );
    const [{ total }] = await this.dataSource.query(
      `SELECT count(*)::int AS total FROM asistente_conversaciones WHERE usuario_id = $1`,
      [usuarioId],
    );
    return { conversaciones, total };
  }

  async buscar(id: string, usuarioId: string): Promise<Conversacion | null> {
    const [conversacion] = await this.dataSource.query(
      `SELECT ${COLUMNAS} FROM asistente_conversaciones WHERE id = $1 AND usuario_id = $2`,
      [id, usuarioId],
    );
    return conversacion ?? null;
  }

  mensajes(conversacionId: string): Promise<Mensaje[]> {
    return this.dataSource.query(
      `SELECT id, autor, contenido, creado_en AS "creadoEn" FROM asistente_mensajes
       WHERE conversacion_id = $1 ORDER BY creado_en, autor DESC`,
      [conversacionId],
    );
  }

  //la pregunta y la respuesta se guardan juntas: si el modelo falla, no queda una pregunta sin responder.
  //id null = conversacion nueva
  async guardar(id: string | null, usuarioId: string, titulo: string, { pregunta, preguntadoEn, respuesta }: Intercambio): Promise<string> {
    return this.dataSource.transaction(async (manager) => {
      let conversacionId = id;
      if (conversacionId) {
        await manager.query(`UPDATE asistente_conversaciones SET actualizado_en = now() WHERE id = $1`, [conversacionId]);
      } else {
        const [creada] = await manager.query(`INSERT INTO asistente_conversaciones (usuario_id, titulo) VALUES ($1, $2) RETURNING id`, [
          usuarioId,
          titulo,
        ]);
        conversacionId = creada.id as string;
      }
      await manager.query(
        `INSERT INTO asistente_mensajes (conversacion_id, autor, contenido, creado_en)
         VALUES ($1, 'USUARIO', $2, $3), ($1, 'ASISTENTE', $4, $5)`,
        [conversacionId, pregunta, preguntadoEn, respuesta, new Date()],
      );
      return conversacionId;
    });
  }
}
