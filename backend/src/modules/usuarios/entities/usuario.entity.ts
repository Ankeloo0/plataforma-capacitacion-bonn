import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

//una fila por persona de SAB, sin copiar sus datos: aqui solo esta lo que SAB no tiene
@Entity('usuarios')
export class Usuario {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'sab_usuario_id', type: 'integer' })
  sabUsuarioId: number;

  //los demas roles se leen de SAB
  @Column({ name: 'es_superusuario', type: 'boolean', default: false })
  esSuperusuario: boolean;

  @Column({ name: 'foto_archivo_id', type: 'uuid', nullable: true })
  fotoArchivoId: string | null;

  @Column({ name: 'version_token', type: 'integer', default: 0 })
  versionToken: number;

  @Column({ name: 'ultimo_acceso_en', type: 'timestamptz', nullable: true })
  ultimoAccesoEn: Date | null;

  @Column({ name: 'intentos_fallidos', type: 'smallint', default: 0 })
  intentosFallidos: number;

  @Column({ name: 'bloqueado_hasta', type: 'timestamptz', nullable: true })
  bloqueadoHasta: Date | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;

  @Column({ name: 'actualizado_por', type: 'uuid', nullable: true })
  actualizadoPor: string | null;
}
