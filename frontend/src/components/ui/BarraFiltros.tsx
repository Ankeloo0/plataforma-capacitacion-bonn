import type { ReactNode } from 'react';
import styles from './BarraFiltros.module.css';

interface BarraFiltrosProps {
  //busqueda y listas de la primera fila
  children: ReactNode;
  //control de estado (Todos, Activos, De baja) en la segunda fila
  estado?: ReactNode;
  //cuantos resultados hay con estos filtros; sin dato, no se muestra
  total?: number;
}

// Busqueda y filtros de un listado en una tarjeta blanca: campos arriba, estado y resultados abajo
export function BarraFiltros({ children, estado, total }: BarraFiltrosProps) {
  return (
    <div className={styles.barra}>
      <div className={styles.campos}>{children}</div>
      {(estado || total !== undefined) && (
        <div className={styles.pie}>
          {estado}
          {total !== undefined && (
            <p className={`${styles.resultados} cifras-tabulares`} aria-live="polite">
              {total} {total === 1 ? 'resultado' : 'resultados'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
