import type { MigrationInterface, QueryRunner } from 'typeorm';

//Migracion 15: un archivo vive en un solo material, igual que las imagenes de una pagina.
//el servicio ya lo revisaba, pero dos guardados al mismo tiempo podian pasar los dos
export class MaterialesArchivoUnico1792500000000 implements MigrationInterface {
  name = 'MaterialesArchivoUnico1792500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const repetidos: { archivo_id: string }[] = await queryRunner.query(
      `SELECT archivo_id FROM materiales WHERE archivo_id IS NOT NULL GROUP BY archivo_id HAVING count(*) > 1`,
    );
    if (repetidos.length > 0) {
      throw new Error(
        `Hay ${repetidos.length} archivos usados en mas de un material (${repetidos.map((r) => r.archivo_id).join(', ')}). ` +
          'Sube de nuevo el archivo en uno de esos materiales antes de aplicar la migracion 15.',
      );
    }
    //varios null no chocan: los enlaces y las paginas no llevan archivo
    await queryRunner.query(`ALTER TABLE materiales ADD CONSTRAINT uq_materiales_archivo UNIQUE (archivo_id)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE materiales DROP CONSTRAINT uq_materiales_archivo`);
  }
}
