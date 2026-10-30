import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { ColumnasAuditoria } from '../../../common/entities/columnas-auditoria.entity.js';

// Final del curso (cursoId) o de un tema (temaId), nunca las dos (ck_evaluaciones_curso_o_tema)
@Entity('evaluaciones')
export class Evaluacion extends ColumnasAuditoria {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'curso_id', type: 'uuid', nullable: true })
  cursoId: string | null;

  @Column({ name: 'tema_id', type: 'uuid', nullable: true })
  temaId: string | null;

  @Column({ type: 'varchar', length: 150 })
  titulo: string;

  @Column({ type: 'text', nullable: true })
  instrucciones: string | null;

  // null = sin tiempo limite
  @Column({ name: 'tiempo_limite_minutos', type: 'smallint', nullable: true })
  tiempoLimiteMinutos: number | null;

  // null = intentos ilimitados
  @Column({ name: 'max_intentos', type: 'smallint', nullable: true })
  maxIntentos: number | null;

  // null = todas las preguntas activas; con un numero, cada intento toma esas al azar
  @Column({ name: 'preguntas_por_intento', type: 'smallint', nullable: true })
  preguntasPorIntento: number | null;
}
