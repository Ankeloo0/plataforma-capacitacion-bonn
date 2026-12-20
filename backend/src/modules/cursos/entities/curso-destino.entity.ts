import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

//debe coincidir con el CHECK de cursos_destinos.tipo
export const TIPOS_DESTINO = {
  TODOS: 'TODOS',
  EMPRESA: 'EMPRESA',
  MARCA: 'MARCA',
  SUCURSAL: 'SUCURSAL',
  EMPLEADO: 'EMPLEADO',
} as const;
export type TipoDestino = (typeof TIPOS_DESTINO)[keyof typeof TIPOS_DESTINO];

//a quien va dirigido un curso. Un destino se agrega o se retira; solo sus dias cambian, al igualar plazos
@Entity('cursos_destinos')
export class CursoDestino {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'curso_id', type: 'uuid' })
  cursoId: string;

  @Column({ type: 'varchar', length: 10 })
  tipo: TipoDestino;

  @Column({ name: 'sab_empresa_id', type: 'integer', nullable: true })
  sabEmpresaId: number | null;

  @Column({ name: 'sab_marca_id', type: 'integer', nullable: true })
  sabMarcaId: number | null;

  @Column({ name: 'sab_sucursal_id', type: 'integer', nullable: true })
  sabSucursalId: number | null;

  //su fila en usuarios
  @Column({ name: 'empleado_id', type: 'uuid', nullable: true })
  empleadoId: string | null;

  @Column({ name: 'sab_departamento_id', type: 'integer', nullable: true })
  sabDepartamentoId: number | null;

  @Column({ name: 'sab_puesto_id', type: 'integer', nullable: true })
  sabPuestoId: number | null;

  //null = sin plazo, o el curso usa fecha fija
  @Column({ name: 'dias_para_completar', type: 'smallint', nullable: true })
  diasParaCompletar: number | null;

  @CreateDateColumn({ name: 'creado_en', type: 'timestamptz' })
  creadoEn: Date;

  @Column({ name: 'creado_por', type: 'uuid' })
  creadoPor: string;
}
