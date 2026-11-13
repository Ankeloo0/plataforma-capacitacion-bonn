import { Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

//columnas de auditoria. las entidades auditables la extienden y el service pone creadoPor y actualizadoPor
//con el usuario de la sesion, nunca con lo que mande el cliente
export abstract class ColumnasAuditoria {
  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;

  @Column({ name: 'creado_por', type: 'uuid' })
  creadoPor: string;

  //null = nunca se ha modificado
  @Column({ name: 'actualizado_por', type: 'uuid', nullable: true })
  actualizadoPor: string | null;
}
