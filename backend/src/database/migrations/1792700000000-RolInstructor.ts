import type { MigrationInterface, QueryRunner } from 'typeorm';

//Migracion 17: rol instructor. usuarios no cambia: sus reglas por rol ya lo tratan como a un administrador
export class RolInstructor1792700000000 implements MigrationInterface {
  name = 'RolInstructor1792700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`INSERT INTO roles (clave, nombre) VALUES ('INSTRUCTOR', 'Instructor') ON CONFLICT (clave) DO NOTHING`);
  }

  //si ya hay instructores, la llave foranea lo impide
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM roles WHERE clave = 'INSTRUCTOR'`);
  }
}
