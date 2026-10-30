import styles from './BarraAvance.module.css';

// Barra de avance: 6 px, relleno azul Bonn y el porcentaje en texto a la derecha,
// nunca dentro de la barra. `etiqueta` es lo que anuncia el lector de pantalla ("Avance del curso").
export function BarraAvance({ valor, etiqueta, className }: { valor: number; etiqueta: string; className?: string }) {
  const porcentaje = Math.min(100, Math.max(0, Math.round(valor)));
  return (
    <div className={[styles.avance, className].filter(Boolean).join(' ')}>
      <div className={styles.barra} role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={100} aria-valuenow={porcentaje}>
        <div className={styles.relleno} style={{ width: `${porcentaje}%` }} />
      </div>
      <span className={`${styles.porcentaje} cifras-tabulares`} aria-hidden="true">
        {porcentaje} %
      </span>
    </div>
  );
}
