import type { MigrationInterface, QueryRunner } from 'typeorm';

const PERMISOS_ANTERIORES = `
  'MARCAS_GESTIONAR', 'CATALOGO_GESTIONAR', 'EMPLEADOS_VER', 'EMPLEADOS_GESTIONAR',
  'EMPLEADOS_RESTABLECER_PASSWORD', 'CURSOS_GESTIONAR', 'CURSOS_PUBLICAR', 'CURSOS_ASIGNAR',
  'INTENTOS_OTORGAR', 'CERTIFICADOS_VER', 'REPORTES_VER', 'ASISTENTE_USAR'`;

// Migracion 10: el superusuario o un administrador con permiso entra como un empleado, solo para ver.
// Cada entrada queda registrada con quien entro, a que empleado y cuando.
export class AccesosComoEmpleado1792000000000 implements MigrationInterface {
  name = 'AccesosComoEmpleado1792000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE usuarios_permisos DROP CONSTRAINT ck_usuarios_permisos_permiso`);
    await queryRunner.query(`
      ALTER TABLE usuarios_permisos ADD CONSTRAINT ck_usuarios_permisos_permiso
        CHECK (permiso IN (${PERMISOS_ANTERIORES}, 'EMPLEADOS_ENTRAR_COMO'))
    `);

    //fin queda NULL si la sesion expira sin volver ni salir
    await queryRunner.query(`
      CREATE TABLE accesos_como_empleado (
        id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id  uuid        NOT NULL,
        empleado_id uuid        NOT NULL,
        inicio      timestamptz NOT NULL DEFAULT now(),
        fin         timestamptz,

        CONSTRAINT fk_accesos_como_empleado_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT fk_accesos_como_empleado_empleado FOREIGN KEY (empleado_id) REFERENCES empleados (id) ON DELETE RESTRICT,
        CONSTRAINT ck_accesos_como_empleado_fin CHECK (fin IS NULL OR fin >= inicio)
      )
    `);
    await queryRunner.query(`CREATE INDEX ix_accesos_como_empleado_usuario ON accesos_como_empleado (usuario_id)`);
    await queryRunner.query(`CREATE INDEX ix_accesos_como_empleado_empleado ON accesos_como_empleado (empleado_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE accesos_como_empleado`);
    await queryRunner.query(`DELETE FROM usuarios_permisos WHERE permiso = 'EMPLEADOS_ENTRAR_COMO'`);
    await queryRunner.query(`ALTER TABLE usuarios_permisos DROP CONSTRAINT ck_usuarios_permisos_permiso`);
    await queryRunner.query(`
      ALTER TABLE usuarios_permisos ADD CONSTRAINT ck_usuarios_permisos_permiso CHECK (permiso IN (${PERMISOS_ANTERIORES}))
    `);
  }
}
