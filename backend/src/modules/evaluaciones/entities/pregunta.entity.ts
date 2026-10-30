import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnasAuditoria } from '../../../common/entities/columnas-auditoria.entity.js';
import { Opcion } from './opcion.entity.js';

// Debe coincidir con el CHECK de preguntas.tipo (migracion 9)
export const TIPOS_PREGUNTA = { UNICA: 'UNICA', MULTIPLE: 'MULTIPLE' } as const;
export type TipoPregunta = (typeof TIPOS_PREGUNTA)[keyof typeof TIPOS_PREGUNTA];

@Entity('preguntas')
export class Pregunta extends ColumnasAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'evaluacion_id', type: 'uuid' })
  evaluacionId: string;

  @Column({ type: 'varchar', length: 10 })
  tipo: TipoPregunta;

  @Column({ type: 'text' })
  enunciado: string;

  // false = desactivada: deja de salir en los intentos nuevos
  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @OneToMany(() => Opcion, (opcion) => opcion.pregunta)
  opciones?: Opcion[];
}
