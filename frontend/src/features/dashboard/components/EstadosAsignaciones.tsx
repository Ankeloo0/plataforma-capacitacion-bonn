import { CircleAlert } from 'lucide-react';
import type { ResumenDashboard } from '../types/dashboard.types';
import { cifra } from '../utils/cifras';
import { porcentajeDe, segmentosDe } from '../utils/estados';
import styles from './EstadosAsignaciones.module.css';

// una barra al 100 %. Aqui el color significa estado.
// Las vencidas no son un segmento: tambien estan sin iniciar o en proceso
export function EstadosAsignaciones({ estados }: { estados: ResumenDashboard['estados'] }) {
  const segmentos = segmentosDe(estados);
  const total = segmentos.reduce((suma, s) => suma + s.valor, 0);

  return (
    <div className={styles.estados}>
      <div className={styles.barra} aria-hidden="true">
        {segmentos
          .filter((s) => s.valor > 0)
          .map((s) => (
            <span
              key={s.clave}
              className={`${styles.segmento} ${styles[s.clave]}`}
              style={{ flexGrow: s.valor }}
              title={`${s.etiqueta}: ${cifra(s.valor)} (${porcentajeDe(s.valor, total)})`}
            />
          ))}
      </div>
      <ul className={styles.leyenda}>
        {segmentos.map((s) => (
          <li key={s.clave} className={styles.elemento}>
            <span className={`${styles.muestra} ${styles[s.clave]}`} aria-hidden="true" />
            <s.icono size={16} strokeWidth={1.75} aria-hidden="true" className={styles.icono} />
            <span>{s.etiqueta}</span>
            <span className={styles.cantidad}>
              {cifra(s.valor)} · {porcentajeDe(s.valor, total)}
            </span>
          </li>
        ))}
      </ul>
      <p className={styles.vencidas}>
        <CircleAlert size={16} strokeWidth={1.75} aria-hidden="true" />
        {estados.vencidas === 0
          ? 'Ninguna asignación vencida.'
          : `${cifra(estados.vencidas)} ${estados.vencidas === 1 ? 'vencida, que ya cuenta' : 'vencidas, que ya cuentan'} como sin iniciar o en proceso.`}
      </p>
    </div>
  );
}
