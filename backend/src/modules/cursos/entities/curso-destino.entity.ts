import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Debe coincidir con el CHECK de cursos_destinos.tipo (migracion 8)
export const TIPOS_DESTINO = {
  TODOS: 'TODOS',
  EMPRESA: 'EMPRESA',
  MARCA: 'MARCA',
  SUCURSAL: 'SUCURSAL',
  EMPLEADO: 'EMPLEADO',
} as const;
export type TipoDestino = (typeof TIPOS_DESTINO)[keyof typeof TIPOS_DESTINO];

// A quien va dirigido un curso. Un destino se agrega o se retira; solo sus dias cambian, al igualar plazos.
@Entity('cursos_destinos')
export class CursoDestino {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'curso_id', type: 'uuid' })
  cursoId: string;

  @Column({ type: 'varchar', length: 10 })
  tipo: TipoDestino;

  @Column({ name: 'empresa_id', type: 'uuid', nullable: true })
  empresaId: string | null;

  @Column({ name: 'marca_id', type: 'uuid', nullable: true })
  marcaId: string | null;

  @Column({ name: 'sucursal_id', type: 'uuid', nullable: true })
  sucursalId: string | null;

  @Column({ name: 'empleado_id', type: 'uuid', nullable: true })
  empleadoId: string | null;

  @Column({ name: 'area_id', type: 'uuid', nullable: true })
  areaId: string | null;

  @Column({ name: 'puesto_id', type: 'uuid', nullable: true })
  puestoId: string | null;

  //null = sin plazo, o el curso usa fecha fija
  @Column({ name: 'dias_para_completar', type: 'smallint', nullable: true })
  diasParaCompletar: number | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @Column({ name: 'creado_por', type: 'uuid' })
  creadoPor: string;
}
