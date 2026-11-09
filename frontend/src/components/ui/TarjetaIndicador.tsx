import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './TarjetaIndicador.module.css';

export type TonoIndicador = 'neutro' | 'info' | 'exito' | 'aviso' | 'critico';

export interface TarjetaIndicadorProps {
  icono: LucideIcon;
  //el estado se lee con el icono, la linea superior y el texto, nunca solo con color
  tono?: TonoIndicador;
  etiqueta: string;
  valor: ReactNode;
  detalle?: ReactNode;
  //contra el periodo anterior: "+12 pts"
  comparacion?: { texto: string; tendencia: 'mejor' | 'peor' | 'igual' };
}

const TENDENCIA: Record<'mejor' | 'peor' | 'igual', LucideIcon> = { mejor: TrendingUp, peor: TrendingDown, igual: Minus };

// Indicador del dashboard con linea superior del color de su estado
export function TarjetaIndicador({ icono: Icono, tono = 'neutro', etiqueta, valor, detalle, comparacion }: TarjetaIndicadorProps) {
  const IconoTendencia = comparacion ? TENDENCIA[comparacion.tendencia] : null;
  return (
    <article className={`${styles.indicador} ${styles[tono]}`}>
      <div className={styles.cabecera}>
        <span className={styles.icono}>
          <Icono size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        {comparacion && IconoTendencia && (
          <span className={`${styles.comparacion} ${styles[comparacion.tendencia]} cifras-tabulares`}>
            <IconoTendencia size={16} strokeWidth={1.75} aria-hidden="true" />
            {comparacion.texto}
          </span>
        )}
      </div>
      <h3 className={styles.etiqueta}>{etiqueta}</h3>
      <p className={`${styles.valor} cifra-serif`}>{valor}</p>
      {detalle && <p className={styles.detalle}>{detalle}</p>}
    </article>
  );
}
