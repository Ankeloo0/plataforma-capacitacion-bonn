import type { MigrationInterface, QueryRunner } from 'typeorm';

//Migracion 19: quien es superusuario se lee de SAB (tb_user.superusuario) en cada peticion, y puede haber varios.
//La marca de la plataforma ya no la llena nadie
export class SuperusuariosDeSab1792900000000 implements MigrationInterface {
  name = 'SuperusuariosDeSab1792900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX uq_usuarios_un_superusuario`);
    await queryRunner.query(`ALTER TABLE usuarios DROP COLUMN es_superusuario`);
  }

  //regresa la columna vacia: quien era superusuario se vuelve a marcar
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE usuarios ADD COLUMN es_superusuario boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`CREATE UNIQUE INDEX uq_usuarios_un_superusuario ON usuarios (es_superusuario) WHERE es_superusuario`);
  }
}
