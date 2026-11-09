import type { MigrationInterface, QueryRunner } from 'typeorm';

// Migracion 12: los intentos de cada empleado en una evaluacion, con sus preguntas y respuestas,
// y los intentos adicionales que se le otorgan.
export class IntentosEvaluaciones1792200000000 implements MigrationInterface {
  name = 'IntentosEvaluaciones1792200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    //calificacion y aprobado son el resultado oficial: se guardan al calificar y no cambian
    await queryRunner.query(`
      CREATE TABLE intentos (
        id            uuid         PRIMARY KEY DEFAULT gen_random_uuid(),
        evaluacion_id uuid         NOT NULL,
        empleado_id   uuid         NOT NULL,
        numero        smallint     NOT NULL,
        iniciado_en   timestamptz  NOT NULL DEFAULT now(),
        expira_en     timestamptz,
        finalizado_en timestamptz,
        calificacion  numeric(5,2),
        aprobado      boolean,

        CONSTRAINT fk_intentos_evaluacion FOREIGN KEY (evaluacion_id) REFERENCES evaluaciones (id) ON DELETE RESTRICT,
        CONSTRAINT fk_intentos_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT ck_intentos_numero CHECK (numero > 0),
        CONSTRAINT ck_intentos_calificacion CHECK (calificacion BETWEEN 0 AND 100),
        CONSTRAINT ck_intentos_resultado CHECK (
          (finalizado_en IS NULL AND calificacion IS NULL AND aprobado IS NULL)
          OR (finalizado_en IS NOT NULL AND calificacion IS NOT NULL AND aprobado IS NOT NULL)
        ),
        CONSTRAINT uq_intentos_numero UNIQUE (evaluacion_id, empleado_id, numero)
      )
    `);
    //aunque lleguen dos clics a la vez, solo uno queda abierto
    await queryRunner.query(`CREATE UNIQUE INDEX uq_intentos_abierto ON intentos (evaluacion_id, empleado_id) WHERE finalizado_en IS NULL`);
    await queryRunner.query(`CREATE INDEX ix_intentos_empleado ON intentos (empleado_id)`);
    //la tarea que cierra los vencidos solo revisa los abiertos con tiempo limite
    await queryRunner.query(`CREATE INDEX ix_intentos_vencimiento ON intentos (expira_en) WHERE finalizado_en IS NULL AND expira_en IS NOT NULL`);

    //las preguntas que le tocaron, en su orden: al volver continua con las mismas
    await queryRunner.query(`
      CREATE TABLE intento_preguntas (
        id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        intento_id    uuid        NOT NULL,
        pregunta_id   uuid        NOT NULL,
        orden         smallint    NOT NULL,
        respondida_en timestamptz,

        CONSTRAINT fk_intento_preguntas_intento FOREIGN KEY (intento_id) REFERENCES intentos (id) ON DELETE CASCADE,
        CONSTRAINT fk_intento_preguntas_pregunta FOREIGN KEY (pregunta_id) REFERENCES preguntas (id) ON DELETE RESTRICT,
        CONSTRAINT ck_intento_preguntas_orden CHECK (orden > 0),
        CONSTRAINT uq_intento_preguntas_pregunta UNIQUE (intento_id, pregunta_id),
        CONSTRAINT uq_intento_preguntas_orden UNIQUE (intento_id, orden)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_intento_preguntas_pregunta ON intento_preguntas (pregunta_id)`);

    //una fila por opcion marcada; sin filas, la pregunta queda sin responder
    await queryRunner.query(`
      CREATE TABLE intento_respuestas (
        id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        intento_pregunta_id uuid NOT NULL,
        opcion_id           uuid NOT NULL,

        CONSTRAINT fk_intento_respuestas_pregunta FOREIGN KEY (intento_pregunta_id) REFERENCES intento_preguntas (id) ON DELETE CASCADE,
        CONSTRAINT fk_intento_respuestas_opcion FOREIGN KEY (opcion_id) REFERENCES opciones (id) ON DELETE RESTRICT,
        CONSTRAINT uq_intento_respuestas_opcion UNIQUE (intento_pregunta_id, opcion_id)
      )
    `);

    //una fila por cada vez que se otorgan: queda quien, cuando y cuantos
    await queryRunner.query(`
      CREATE TABLE intentos_adicionales (
        id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        evaluacion_id uuid        NOT NULL,
        empleado_id   uuid        NOT NULL,
        cantidad      smallint    NOT NULL,
        otorgado_por  uuid        NOT NULL,
        otorgado_en   timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_intentos_adicionales_evaluacion FOREIGN KEY (evaluacion_id) REFERENCES evaluaciones (id) ON DELETE RESTRICT,
        CONSTRAINT fk_intentos_adicionales_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT fk_intentos_adicionales_otorgado_por FOREIGN KEY (otorgado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT ck_intentos_adicionales_cantidad CHECK (cantidad > 0)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_intentos_adicionales_evaluacion_empleado ON intentos_adicionales (evaluacion_id, empleado_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE intentos_adicionales`);
    await queryRunner.query(`DROP TABLE intento_respuestas`);
    await queryRunner.query(`DROP TABLE intento_preguntas`);
    await queryRunner.query(`DROP TABLE intentos`);
  }
}
