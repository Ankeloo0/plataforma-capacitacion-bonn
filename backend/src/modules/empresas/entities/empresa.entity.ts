import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnasAuditoria } from '../../../common/entities/columnas-auditoria.entity.js';

//solo lo que SAB no tiene. La fila se crea la primera vez que alguien configura esa empresa
@Entity('empresas')
export class Empresa extends ColumnasAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sab_empresa_id', type: 'integer' })
  sabEmpresaId: number;

  //los folios de sus certificados empiezan con este prefijo
  @Column({ name: 'prefijo_folio', type: 'varchar', length: 6 })
  prefijoFolio: string;

  @Column({ name: 'logo_archivo_id', type: 'uuid', nullable: true })
  logoArchivoId: string | null;

  @Column({ name: 'firmante_nombre', type: 'varchar', length: 150, nullable: true })
  firmanteNombre: string | null;

  @Column({ name: 'firmante_cargo', type: 'varchar', length: 150, nullable: true })
  firmanteCargo: string | null;

  @Column({ name: 'firma_archivo_id', type: 'uuid', nullable: true })
  firmaArchivoId: string | null;
}
