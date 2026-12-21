import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnasAuditoria } from '../../../common/entities/columnas-auditoria.entity.js';

//solo lo que SAB no tiene. La fila se crea la primera vez que alguien configura esa marca
@Entity('marcas')
export class Marca extends ColumnasAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sab_marca_id', type: 'integer' })
  sabMarcaId: number;

  @Column({ name: 'logo_archivo_id', type: 'uuid', nullable: true })
  logoArchivoId: string | null;

  //se agregan a las instrucciones globales del asistente para los empleados de la marca
  @Column({ name: 'instrucciones_asistente', type: 'text', nullable: true })
  instruccionesAsistente: string | null;
}
