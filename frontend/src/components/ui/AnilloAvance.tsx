import { useId } from 'react';
import styles from './AnilloAvance.module.css';

export interface AnilloAvanceProps {
  //0 a 100
  valor: number;
  //lo que anuncia el lector de pantalla: "Cumplimiento de obligatorios"
  etiqueta: string;
  //versalitas bajo la cifra ("Cumplido"); solo en el tamano grande
  leyenda?: string;
  tamano?: 'grande' | 'chico';
  //noche: dorado sobre azul noche; claro: azul sobre blanco
  tono?: 'noche' | 'claro';
  className?: string;
}

const MEDIDAS = { grande: { lado: 232, trazo: 12 }, chico: { lado: 64, trazo: 6 } };

// Anillo de avance con la cifra en serif al centro
export function AnilloAvance({ valor, etiqueta, leyenda, tamano = 'grande', tono = 'claro', className }: AnilloAvanceProps) {
  const porcentaje = Math.min(100, Math.max(0, Math.round(valor)));
  const { lado, trazo } = MEDIDAS[tamano];
  const radio = (lado - trazo) / 2;
  const circunferencia = 2 * Math.PI * radio;
  //el id del degradado no puede llevar ":" dentro de url()
  const idDegradado = `anillo-${useId().replace(/:/g, '')}`;

  return (
    <div
      className={[styles.anillo, styles[tamano], styles[tono], className].filter(Boolean).join(' ')}
      style={{ width: lado, height: lado }}
      role="img"
      aria-label={`${etiqueta}: ${porcentaje} %`}
    >
      <svg width={lado} height={lado} viewBox={`0 0 ${lado} ${lado}`} aria-hidden="true">
        <defs>
          <linearGradient id={idDegradado} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" className={styles.paradaInicio} />
            <stop offset="100%" className={styles.paradaFin} />
          </linearGradient>
        </defs>
        <circle className={styles.pista} cx={lado / 2} cy={lado / 2} r={radio} strokeWidth={trazo} fill="none" />
        <circle
          className={styles.arco}
          cx={lado / 2}
          cy={lado / 2}
          r={radio}
          strokeWidth={trazo}
          fill="none"
          stroke={`url(#${idDegradado})`}
          strokeLinecap="round"
          strokeDasharray={circunferencia}
          strokeDashoffset={circunferencia * (1 - porcentaje / 100)}
          transform={`rotate(-90 ${lado / 2} ${lado / 2})`}
        />
      </svg>
      <div className={styles.centro} aria-hidden="true">
        <span className={`${styles.cifra} cifra-serif`}>
          {porcentaje}
          <span className={styles.signo}>%</span>
        </span>
        {leyenda && tamano === 'grande' && <span className={styles.leyenda}>{leyenda}</span>}
      </div>
    </div>
  );
}
