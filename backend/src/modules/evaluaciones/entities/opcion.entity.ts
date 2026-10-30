import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation } from 'typeorm';
import { Pregunta } from './pregunta.entity.js';

@Entity('opciones')
export class Opcion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'pregunta_id', type: 'uuid' })
  preguntaId: string;

  //Relation evita que la importacion circular con Pregunta truene al cargar las entidades por carpeta (migraciones)
  @ManyToOne(() => Pregunta, (pregunta) => pregunta.opciones)
  @JoinColumn({ name: 'pregunta_id' })
  pregunta?: Relation<Pregunta>;

  @Column({ type: 'varchar', length: 500 })
  texto: string;

  @Column({ name: 'es_correcta', type: 'boolean', default: false })
  esCorrecta: boolean;

  //el orden del editor; al empleado le salen revueltas
  @Column({ type: 'smallint' })
  orden: number;
}
