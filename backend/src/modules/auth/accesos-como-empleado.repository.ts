import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import type { DataSource } from 'typeorm';

@Injectable()
export class AccesosComoEmpleadoRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async empleado(empleadoId: string): Promise<{ usuarioId: string; sucursalId: string } | null> {
    const [fila]: { usuarioId: string; sucursalId: string }[] = await this.dataSource.query(
      `SELECT u.id AS "usuarioId", u.sucursal_id AS "sucursalId" FROM empleados e JOIN usuarios u ON u.id = e.usuario_id WHERE e.id = $1`,
      [empleadoId],
    );
    return fila ?? null;
  }

  async registrar(usuarioId: string, empleadoId: string): Promise<string> {
    const [fila]: { id: string }[] = await this.dataSource.query(
      `INSERT INTO accesos_como_empleado (usuario_id, empleado_id) VALUES ($1, $2) RETURNING id`,
      [usuarioId, empleadoId],
    );
    return fila.id;
  }

  //un acceso cerrado ya no sirve, aunque alguien conserve una copia del token
  async abierto(id: string, usuarioId: string): Promise<boolean> {
    const filas: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM accesos_como_empleado WHERE id = $1 AND usuario_id = $2 AND fin IS NULL`,
      [id, usuarioId],
    );
    return filas.length > 0;
  }

  async cerrar(id: string): Promise<void> {
    await this.dataSource.query(`UPDATE accesos_como_empleado SET fin = now() WHERE id = $1 AND fin IS NULL`, [id]);
  }
}
