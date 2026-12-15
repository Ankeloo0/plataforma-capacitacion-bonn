import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';
import type { ProveedorLlm } from '../../../common/constants/proveedores-llm.js';

//una sola fila (id = 1) para toda la plataforma, creada por la migracion
@Entity('configuracion_asistente')
export class ConfiguracionAsistente {
  @PrimaryColumn({ type: 'smallint' })
  id: number;

  @Column({ type: 'boolean', default: false })
  activo: boolean;

  @Column({ type: 'varchar', length: 20, nullable: true })
  proveedor: ProveedorLlm | null;

  //null = la direccion oficial del proveedor
  @Column({ name: 'url_base', type: 'varchar', length: 300, nullable: true })
  urlBase: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  modelo: string | null;

  @Column({ name: 'api_key_cifrada', type: 'text', nullable: true })
  apiKeyCifrada: string | null;

  @Column({ name: 'api_key_ultimos4', type: 'varchar', length: 4, nullable: true })
  apiKeyUltimos4: string | null;

  //postgres devuelve numeric como texto
  @Column({ type: 'numeric', precision: 3, scale: 2, transformer: { to: (v: number) => v, from: (v: string) => Number(v) } })
  temperatura: number;

  @Column({ name: 'max_tokens_respuesta', type: 'integer' })
  maxTokensRespuesta: number;

  @Column({ name: 'instrucciones_sistema', type: 'text', nullable: true })
  instruccionesSistema: string | null;

  @Column({ name: 'actualizado_por', type: 'uuid', nullable: true })
  actualizadoPor: string | null;

  @UpdateDateColumn({ name: 'actualizado_en', type: 'timestamptz' })
  actualizadoEn: Date;
}
