import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 13: los certificados emitidos y el consecutivo de su folio.
export class Certificados1792300000000 implements MigrationInterface {
  name = 'Certificados1792300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    //una sola secuencia para la plataforma. nextval no se revierte: un rollback puede dejar un hueco
    await queryRunner.query(`CREATE SEQUENCE seq_folio_certificado`);
    //los nombres, las horas, el logotipo y el firmante son una copia: el certificado no cambia aunque cambien los originales
    await queryRunner.query(`
      CREATE TABLE certificados (
        id                 uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
        folio              varchar(25)   NOT NULL,
        empleado_id        uuid          NOT NULL,
        curso_id           uuid          NOT NULL,
        emitido_en         timestamptz   NOT NULL DEFAULT now(),
        nombre_empleado    varchar(200)  NOT NULL,
        nombre_empresa     varchar(120)  NOT NULL,
        nombre_sucursal    varchar(120)  NOT NULL,
        nombre_marca       varchar(80)   NOT NULL,
        titulo_curso       varchar(150)  NOT NULL,
        duracion_horas     numeric(6,2)  NOT NULL,
        calificacion_final numeric(5,2)  NOT NULL,
        logo_archivo_id    uuid,
        firmante_nombre    varchar(150),
        firmante_cargo     varchar(150),
        firma_archivo_id   uuid,

        CONSTRAINT uq_certificados_folio UNIQUE (folio),
        CONSTRAINT uq_certificados_empleado_curso UNIQUE (empleado_id, curso_id),
        CONSTRAINT fk_certificados_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT fk_certificados_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE RESTRICT,
        CONSTRAINT fk_certificados_logo FOREIGN KEY (logo_archivo_id) REFERENCES archivos (id) ON DELETE RESTRICT,
        CONSTRAINT fk_certificados_firma FOREIGN KEY (firma_archivo_id) REFERENCES archivos (id) ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_certificados_curso ON certificados (curso_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE certificados`);
    await queryRunner.query(`DROP SEQUENCE seq_folio_certificado`);
  }
}
