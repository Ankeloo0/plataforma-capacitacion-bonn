import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 9: evaluaciones de tema y final con sus preguntas y opciones, y el progreso
// de cada empleado en cada material.
export class EvaluacionesProgreso1791900000000 implements MigrationInterface {
  name = 'EvaluacionesProgreso1791900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Una fila por empleado y material con sus contadores; el avance del curso no se guarda, se calcula
    await queryRunner.query(`
      CREATE TABLE progreso_materiales (
        id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        empleado_id         uuid        NOT NULL,
        material_id         uuid        NOT NULL,
        primera_consulta_en timestamptz NOT NULL,
        ultima_consulta_en  timestamptz NOT NULL,
        total_consultas     integer     NOT NULL DEFAULT 1,
        completado_en       timestamptz,

        CONSTRAINT fk_progreso_materiales_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT fk_progreso_materiales_material FOREIGN KEY (material_id) REFERENCES materiales (id) ON DELETE RESTRICT,
        CONSTRAINT ck_progreso_materiales_consultas CHECK (total_consultas >= 1),
        CONSTRAINT uq_progreso_materiales_empleado_material UNIQUE (empleado_id, material_id)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_progreso_materiales_material ON progreso_materiales (material_id)`);

    // De un tema o final del curso, nunca las dos. preguntas_por_intento vacio = todas las preguntas activas
    await queryRunner.query(`
      CREATE TABLE evaluaciones (
        id                    uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        curso_id              uuid,
        tema_id               uuid,
        titulo                varchar(150) NOT NULL,
        instrucciones         text,
        tiempo_limite_minutos smallint,
        max_intentos          smallint,
        preguntas_por_intento smallint,
        creado_en             timestamptz  NOT NULL DEFAULT now(),
        actualizado_en        timestamptz  NOT NULL DEFAULT now(),
        creado_por            uuid         NOT NULL,
        actualizado_por       uuid,

        CONSTRAINT fk_evaluaciones_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE CASCADE,
        CONSTRAINT fk_evaluaciones_tema FOREIGN KEY (tema_id) REFERENCES temas (id) ON DELETE CASCADE,
        CONSTRAINT fk_evaluaciones_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_evaluaciones_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT ck_evaluaciones_curso_o_tema CHECK ((curso_id IS NULL) <> (tema_id IS NULL)),
        CONSTRAINT ck_evaluaciones_tiempo CHECK (tiempo_limite_minutos > 0),
        CONSTRAINT ck_evaluaciones_intentos CHECK (max_intentos > 0),
        CONSTRAINT ck_evaluaciones_preguntas_por_intento CHECK (preguntas_por_intento > 0)
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_evaluaciones_final ON evaluaciones (curso_id) WHERE curso_id IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_evaluaciones_tema ON evaluaciones (tema_id) WHERE tema_id IS NOT NULL`);

    // Una pregunta con respuestas no se edita: se desactiva y se crea otra
    await queryRunner.query(`
      CREATE TABLE preguntas (
        id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        evaluacion_id   uuid        NOT NULL,
        tipo            varchar(10) NOT NULL DEFAULT 'UNICA',
        enunciado       text        NOT NULL,
        activo          boolean     NOT NULL DEFAULT true,
        creado_en       timestamptz NOT NULL DEFAULT now(),
        actualizado_en  timestamptz NOT NULL DEFAULT now(),
        creado_por      uuid        NOT NULL,
        actualizado_por uuid,

        CONSTRAINT fk_preguntas_evaluacion FOREIGN KEY (evaluacion_id) REFERENCES evaluaciones (id) ON DELETE CASCADE,
        CONSTRAINT fk_preguntas_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_preguntas_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT ck_preguntas_tipo CHECK (tipo IN ('UNICA', 'MULTIPLE'))
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_preguntas_evaluacion ON preguntas (evaluacion_id)`);

    // Cuantas correctas lleva cada tipo lo revisa el servicio: un CHECK no compara varias filas
    await queryRunner.query(`
      CREATE TABLE opciones (
        id          uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        pregunta_id uuid         NOT NULL,
        texto       varchar(500) NOT NULL,
        es_correcta boolean      NOT NULL DEFAULT false,
        orden       smallint     NOT NULL,

        CONSTRAINT fk_opciones_pregunta FOREIGN KEY (pregunta_id) REFERENCES preguntas (id) ON DELETE CASCADE,
        CONSTRAINT ck_opciones_orden CHECK (orden > 0),
        CONSTRAINT uq_opciones_pregunta_orden UNIQUE (pregunta_id, orden)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE opciones`);
    await queryRunner.query(`DROP TABLE preguntas`);
    await queryRunner.query(`DROP TABLE evaluaciones`);
    await queryRunner.query(`DROP TABLE progreso_materiales`);
  }
}
