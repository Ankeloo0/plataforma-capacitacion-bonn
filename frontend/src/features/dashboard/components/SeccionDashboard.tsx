import { useId, type ReactNode } from 'react';
import styles from './SeccionDashboard.module.css';

interface SeccionDashboardProps {
  etiqueta: string;
  titulo: string;
  descripcion: ReactNode;
  //control a la derecha del titulo (el periodo)
  accion?: ReactNode;
  children: ReactNode;
}

// Separa lo que se mide a hoy de lo que depende del periodo
export function SeccionDashboard({ etiqueta, titulo, descripcion, accion, children }: SeccionDashboardProps) {
  const idTitulo = useId();
  return (
    <section className={styles.seccion} aria-labelledby={idTitulo}>
      <header className={styles.encabezado}>
        <div className={styles.textos}>
          <span className="etiqueta-seccion">{etiqueta}</span>
          <h2 id={idTitulo} className={styles.titulo}>
            {titulo}
          </h2>
          <p className={styles.descripcion}>{descripcion}</p>
        </div>
        {accion && <div className={styles.accion}>{accion}</div>}
      </header>
      {children}
    </section>
  );
}
