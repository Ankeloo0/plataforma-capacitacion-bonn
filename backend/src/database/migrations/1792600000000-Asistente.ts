import type { MigrationInterface, QueryRunner } from 'typeorm';

//Migracion 16: configuracion del asistente y sus conversaciones
export class Asistente1792600000000 implements MigrationInterface {
  name = 'Asistente1792600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE configuracion_asistente (
        id                     smallint      PRIMARY KEY,
        activo                 boolean       NOT NULL DEFAULT false,
        proveedor              varchar(20),
        url_base               varchar(300),
        modelo                 varchar(100),
        api_key_cifrada        text,
        api_key_ultimos4       varchar(4),
        temperatura            numeric(3,2)  NOT NULL DEFAULT 0.20,
        max_tokens_respuesta   integer       NOT NULL DEFAULT 1024,
        instrucciones_sistema  text,
        actualizado_por        uuid,
        actualizado_en         timestamptz   NOT NULL DEFAULT now(),

        CONSTRAINT ck_configuracion_asistente_fila_unica CHECK (id = 1),
        CONSTRAINT ck_configuracion_asistente_proveedor CHECK (proveedor IN ('GROQ', 'OPENAI', 'OLLAMA')),
        CONSTRAINT ck_configuracion_asistente_temperatura CHECK (temperatura BETWEEN 0 AND 2),
        CONSTRAINT ck_configuracion_asistente_max_tokens CHECK (max_tokens_respuesta > 0),
        CONSTRAINT ck_configuracion_asistente_activo CHECK (activo = false OR (proveedor IS NOT NULL AND modelo IS NOT NULL)),
        CONSTRAINT fk_configuracion_asistente_actualizado_por FOREIGN KEY (actualizado_por) REFERENCES usuarios (id) ON DELETE RESTRICT
      )
    `);
    //la unica fila: el asistente empieza apagado
    await queryRunner.query(`INSERT INTO configuracion_asistente (id) VALUES (1)`);

    await queryRunner.query(`
      CREATE TABLE asistente_conversaciones (
        id              uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id      uuid          NOT NULL,
        curso_id        uuid,
        titulo          varchar(150),
        creado_en       timestamptz   NOT NULL DEFAULT now(),
        actualizado_en  timestamptz   NOT NULL DEFAULT now(),

        CONSTRAINT fk_asistente_conversaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
        CONSTRAINT fk_asistente_conversaciones_curso FOREIGN KEY (curso_id) REFERENCES cursos (id) ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX ix_asistente_conversaciones_usuario ON asistente_conversaciones (usuario_id, actualizado_en DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE asistente_mensajes (
        id               uuid          PRIMARY KEY DEFAULT gen_random_uuid(),
        conversacion_id  uuid          NOT NULL,
        autor            varchar(10)   NOT NULL,
        contenido        text          NOT NULL,
        creado_en        timestamptz   NOT NULL DEFAULT now(),

        CONSTRAINT ck_asistente_mensajes_autor CHECK (autor IN ('USUARIO', 'ASISTENTE')),
        CONSTRAINT fk_asistente_mensajes_conversacion FOREIGN KEY (conversacion_id) REFERENCES asistente_conversaciones (id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_asistente_mensajes_conversacion ON asistente_mensajes (conversacion_id, creado_en)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE asistente_mensajes`);
    await queryRunner.query(`DROP TABLE asistente_conversaciones`);
    await queryRunner.query(`DROP TABLE configuracion_asistente`);
  }
}
