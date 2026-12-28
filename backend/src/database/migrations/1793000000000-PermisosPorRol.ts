import type { MigrationInterface, QueryRunner } from 'typeorm';

const PERMISOS = [
  'MARCAS_GESTIONAR',
  'EMPLEADOS_VER',
  'EMPLEADOS_DESBLOQUEAR',
  'EMPLEADOS_ENTRAR_COMO',
  'CURSOS_GESTIONAR',
  'CURSOS_PUBLICAR',
  'CURSOS_ASIGNAR',
  'INTENTOS_OTORGAR',
  'CERTIFICADOS_VER',
  'REPORTES_VER',
  'ASISTENTE_USAR',
];

//Migracion 20: los permisos salen del rol de SAB (constantes en common/constants/permisos.ts)
//y ya no se marcan por persona, asi que la tabla sobra
export class PermisosPorRol1793000000000 implements MigrationInterface {
  name = 'PermisosPorRol1793000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE usuarios_permisos`);
  }

  //regresa la tabla vacia, como quedo en la migracion 18
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE usuarios_permisos (
        id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
        usuario_id uuid        NOT NULL,
        permiso    varchar(40) NOT NULL,
        creado_por uuid        NOT NULL,
        creado_en  timestamptz NOT NULL DEFAULT now(),

        CONSTRAINT fk_usuarios_permisos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
        CONSTRAINT fk_usuarios_permisos_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id) ON DELETE RESTRICT,
        CONSTRAINT uq_usuarios_permisos UNIQUE (usuario_id, permiso),
        CONSTRAINT ck_usuarios_permisos_permiso CHECK (permiso IN (${PERMISOS.map((p) => `'${p}'`).join(', ')}))
      )
    `);
  }
}
