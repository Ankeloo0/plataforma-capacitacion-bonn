import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import styles from './TarjetaIndicador.module.css';

export type TonoIndicador = 'neutro' | 'info' | 'exito' | 'aviso' | 'critico';

export interface TarjetaIndicadorProps {
  icono: LucideIcon;
  //el estado se lee con el icono, su etiqueta y el texto, nunca solo con color
  tono?: TonoIndicador;
  etiqueta: string;
  valor: ReactNode;
  detalle?: ReactNode;
  //contra el periodo anterior: "+12 pts vs. 1–9 oct"
  comparacion?: { texto: string; tendencia: 'mejor' | 'peor' | 'igual' } | null;
  //valores ya cargados en orden de tiempo; solo dibuja la forma, la cifra exacta esta en su grafica
  serie?: number[];
}

const TENDENCIA: Record<'mejor' | 'peor' | 'igual', LucideIcon> = { mejor: TrendingUp, peor: TrendingDown, igual: Minus };

//"+12 pts vs. 1–9 oct": la diferencia va en la pildora y el periodo contra el que se compara, al lado
function partir(texto: string): [string, string | null] {
  const corte = texto.indexOf(' vs. ');
  return corte === -1 ? [texto, null] : [texto.slice(0, corte), texto.slice(corte + 1)];
}

// Indicador del dashboard: icono y etiqueta, cifra con su forma en el tiempo y la comparacion al pie
export function TarjetaIndicador({ icono: Icono, tono = 'neutro', etiqueta, valor, detalle, comparacion, serie }: TarjetaIndicadorProps) {
  const IconoTendencia = comparacion ? TENDENCIA[comparacion.tendencia] : null;
  const [diferencia, contra] = comparacion ? partir(comparacion.texto) : ['', null];
  return (
    <article className={`${styles.indicador} ${styles[tono]}`}>
      <header className={styles.cabecera}>
        <span className={styles.icono}>
          <Icono size={20} strokeWidth={1.75} aria-hidden="true" />
        </span>
        <h3 className={styles.etiqueta}>{etiqueta}</h3>
      </header>
      <div className={styles.cuerpo}>
        <div className={styles.cifras}>
          <p className={`${styles.valor} cifra-serif`}>{valor}</p>
          {detalle && <p className={`${styles.detalle} cifras-tabulares`}>{detalle}</p>}
        </div>
        {serie && serie.length > 1 && <Trazo serie={serie} />}
      </div>
      {comparacion && IconoTendencia && (
        <p className={`${styles.pie} cifras-tabulares`}>
          <span className={`${styles.comparacion} ${styles[comparacion.tendencia]}`}>
            <IconoTendencia size={16} strokeWidth={1.75} aria-hidden="true" />
            {diferencia}
          </span>
          {contra && <> <span className={styles.contra}>{contra}</span></>}
        </p>
      )}
    </article>
  );
}

const ANCHO = 132;
const ALTO = 52;
//aire para que el punto final y el grosor del trazo no se corten
const MARGEN = 5;

// Trazo con un velo debajo y un punto en el ultimo valor; decorativo, la grafica completa esta en la pagina
function Trazo({ serie }: { serie: number[] }) {
  const idVelo = `trazo-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const min = Math.min(...serie);
  const rango = Math.max(...serie) - min || 1;
  const puntos = serie.map((v, i) => [
    MARGEN + (i / (serie.length - 1)) * (ANCHO - MARGEN * 2),
    ALTO - MARGEN - ((v - min) / rango) * (ALTO - MARGEN * 2),
  ]);
  const linea = puntos.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  const [ultX, ultY] = puntos[puntos.length - 1];
  const area = `${linea} L${ultX.toFixed(1)} ${ALTO} L${MARGEN} ${ALTO} Z`;

  return (
    <svg className={styles.trazo} width={ANCHO} height={ALTO} viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={idVelo} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--color-marca)" stopOpacity={0.2} />
          <stop offset="100%" stopColor="var(--color-marca)" stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${idVelo})`} />
      <path d={linea} fill="none" stroke="var(--color-marca)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={ultX} cy={ultY} r={3.5} fill="var(--fondo)" stroke="var(--color-marca)" strokeWidth={2} />
    </svg>
  );
}
