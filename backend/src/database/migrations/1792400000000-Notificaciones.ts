import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 14: los avisos dentro de la plataforma.
export class Notificaciones1792400000000 implements MigrationInterface {
  name = 'Notificaciones1792400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    //el titulo y el mensaje son una copia: el aviso no cambia aunque cambie el curso
    await queryRunner.query(`
      CREATE TABLE notificaciones (
        id          uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id  uuid          NOT NULL,
        tipo        varchar(30)   NOT NULL,
        titulo      varchar(150)  NOT NULL,
        mensaje     varchar(500)  NOT NULL,
        curso_id    uuid,
        leida_en    timestamptz,
        creado_en   timestamptz   NOT NULL DEFAULT now(),

        CONSTRAINT ck_notificaciones_tipo CHECK (tipo IN ('CURSO_ASIGNADO', 'CURSO_POR_VENCER', 'CERTIFICADO_EMITIDO', 'PASSWORD_RESTABLECIDA')),
        CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
        CONSTRAINT fk_notificaciones_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_notificaciones_usuario_leida ON notificaciones (usuario_id, leida_en)`);
    //"por vencer" se avisa una sola vez por curso y empleado
    await queryRunner.query(`
      CREATE UNIQUE INDEX uq_notificaciones_por_vencer ON notificaciones (usuario_id, curso_id)
      WHERE tipo = 'CURSO_POR_VENCER'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE notificaciones`);
  }
}
