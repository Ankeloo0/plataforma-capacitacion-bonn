import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 11: el segundo del video donde se quedo cada empleado, para continuar desde ahi.
// Solo la usan los videos; NULL = no lo ha reproducido o no es video.
export class PosicionVideo1792100000000 implements MigrationInterface {
  name = 'PosicionVideo1792100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE progreso_materiales
        ADD COLUMN posicion_segundos integer,
        ADD CONSTRAINT ck_progreso_materiales_posicion CHECK (posicion_segundos >= 0)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE progreso_materiales DROP COLUMN posicion_segundos`);
  }
}
